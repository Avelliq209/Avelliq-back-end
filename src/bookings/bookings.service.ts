import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import Stripe from 'stripe';

import { getCategoryLabelFor } from '../auth/professional-options';
import { FieldEncryptionService } from '../common/crypto/field-encryption.service';
import type { Prisma } from '../generated/prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { StripeService } from '../payments/stripe.service';
import { PrismaService } from '../prisma/prisma.service';
import { LISTED_PROFILE_WHERE } from '../professionals/profile-completion';
import {
  BOOKING_PARTIES_SELECT,
  bookingNotifications,
  type PaymentOutcome,
} from './booking-notifications';
import {
  SCHEDULED_BOOKING_STATUSES,
  VISIBLE_BOOKING_STATUSES,
} from './booking-queries';
import {
  assertBookableSchedule,
  createBookingReference,
  describeCard,
  priceBooking,
} from './booking-rules';
import {
  BOOKING_DETAIL_SELECT,
  type BookingDetailDto,
  type BookingForDetail,
  type CreateBookingResultDto,
  toBookingDetail,
} from './dto/booking-detail.dto';
import {
  BOOKING_SUMMARY_SELECT,
  type BookingSummaryDto,
  toBookingSummary,
} from './dto/booking-summary.dto';
import type {
  BookingCareDetails,
  CreateBookingDto,
} from './dto/create-booking.dto';

/** Enough for a month view; keeps a single request from scanning a client's whole history. */
const MAX_SCHEDULE_RANGE_MS = 62 * 24 * 60 * 60 * 1000;
const REFERENCE_ATTEMPTS = 3;
const BOOKING_NOT_FOUND_MESSAGE = 'Booking not found.';
const PROFESSIONAL_NOT_FOUND_MESSAGE = 'Professional not found.';
const PAYMENT_UNAVAILABLE_MESSAGE =
  "We couldn't reach the payment provider. You have not been charged.";

const isUniqueViolation = (error: unknown) =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  error.code === 'P2002';

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    private readonly encryption: FieldEncryptionService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Bookings starting in [from, to), cancelled ones left out, earliest first. */
  async getSchedule(
    clientId: string,
    from: Date,
    to: Date,
  ): Promise<BookingSummaryDto[]> {
    const range = to.getTime() - from.getTime();
    if (range <= 0) {
      throw new BadRequestException('"to" must be after "from".');
    }
    if (range > MAX_SCHEDULE_RANGE_MS) {
      throw new BadRequestException(
        'The schedule range can span at most 62 days.',
      );
    }

    const bookings = await this.prisma.booking.findMany({
      where: {
        clientId,
        status: { in: SCHEDULED_BOOKING_STATUSES },
        startsAt: { gte: from, lt: to },
      },
      orderBy: { startsAt: 'asc' },
      select: BOOKING_SUMMARY_SELECT,
    });
    return bookings.map(toBookingSummary);
  }

  async listBookings(clientId: string): Promise<BookingDetailDto[]> {
    const bookings = await this.prisma.booking.findMany({
      where: { clientId, status: { in: VISIBLE_BOOKING_STATUSES } },
      orderBy: { startsAt: 'asc' },
      select: BOOKING_DETAIL_SELECT,
    });
    return bookings.map((booking) => this.toDetail(booking));
  }

  async getBooking(
    clientId: string,
    reference: string,
  ): Promise<BookingDetailDto> {
    const booking = await this.prisma.booking.findFirst({
      where: { clientId, reference, status: { in: VISIBLE_BOOKING_STATUSES } },
      select: BOOKING_DETAIL_SELECT,
    });
    if (!booking) throw new NotFoundException(BOOKING_NOT_FOUND_MESSAGE);
    return this.toDetail(booking);
  }

  /**
   * Prices the booking from the professional's current rate, then charges the card in one step.
   * A declined card removes the unpaid booking; a card that needs 3D Secure returns a client
   * secret, and the booking is confirmed by syncPayment or the webhook once that finishes.
   */
  async createBooking(
    clientId: string,
    dto: CreateBookingDto,
    now = new Date(),
  ): Promise<CreateBookingResultDto> {
    const stripe = this.stripe.client;
    const professional = await this.prisma.professionalProfile.findFirst({
      where: { ...LISTED_PROFILE_WHERE, userId: dto.professionalId },
      select: {
        firstName: true,
        lastName: true,
        serviceCategory: true,
        roleTitle: true,
        hourlyRate: true,
        availableDays: true,
      },
    });
    if (!professional?.hourlyRate) {
      throw new NotFoundException(PROFESSIONAL_NOT_FOUND_MESSAGE);
    }

    assertBookableSchedule({
      ...dto,
      availableDays: professional.availableDays,
      now,
    });
    const price = priceBooking(
      dto.startsAt,
      dto.endsAt,
      professional.hourlyRate,
    );

    const booking = await this.insertWithUniqueReference({
      clientId,
      professionalId: dto.professionalId,
      serviceCategory: professional.serviceCategory,
      serviceDetail: professional.roleTitle,
      location: `At your home · ${dto.care.city}`,
      status: 'AWAITING_PAYMENT',
      startsAt: dto.startsAt,
      endsAt: dto.endsAt,
      timeZone: dto.timeZone,
      careDetails: this.encryption.encrypt(JSON.stringify(dto.care)),
      hourlyRate: professional.hourlyRate,
      careAmountCents: price.careAmountCents,
      serviceFeeCents: price.serviceFeeCents,
      totalCents: price.totalCents,
    });

    let intent: Stripe.PaymentIntent;
    try {
      intent = await stripe.paymentIntents.create(
        {
          amount: price.totalCents,
          currency: 'usd',
          confirm: true,
          confirmation_token: dto.confirmationTokenId,
          allowed_payment_method_types: ['card'],
          description: `${getCategoryLabelFor(professional.serviceCategory)} with ${professional.firstName} ${professional.lastName}`,
          metadata: { bookingId: booking.id, reference: booking.reference },
          expand: ['payment_method'],
        },
        { idempotencyKey: `booking-${booking.id}` },
      );
    } catch (error) {
      await this.prisma.booking.delete({ where: { id: booking.id } });
      if (error instanceof Stripe.errors.StripeCardError) {
        throw new BadRequestException(error.message);
      }
      if (error instanceof Stripe.errors.StripeInvalidRequestError) {
        throw new BadRequestException(
          'Your payment details expired. Please enter them again.',
        );
      }
      this.logger.error('Creating the PaymentIntent failed', error);
      throw new BadGatewayException(PAYMENT_UNAVAILABLE_MESSAGE);
    }

    const updated = await this.applyPaymentIntent(intent, booking.id);
    return {
      booking: this.toDetail(updated),
      paymentClientSecret:
        intent.status === 'requires_action' ? intent.client_secret : null,
    };
  }

  /** Called after 3D Secure finishes on the client, so the booking does not wait for the webhook. */
  async syncPayment(
    clientId: string,
    reference: string,
  ): Promise<BookingDetailDto> {
    const booking = await this.prisma.booking.findFirst({
      where: { clientId, reference },
      select: { id: true, paymentIntentId: true },
    });
    if (!booking?.paymentIntentId) {
      throw new NotFoundException(BOOKING_NOT_FOUND_MESSAGE);
    }

    const intent = await this.stripe.client.paymentIntents.retrieve(
      booking.paymentIntentId,
      { expand: ['payment_method'] },
    );
    const updated = await this.applyPaymentIntent(intent, booking.id);
    if (updated.status === 'AWAITING_PAYMENT') {
      throw new BadRequestException(
        "Your card wasn't authorized. Please try again or use another card.",
      );
    }
    return this.toDetail(updated);
  }

  async handleStripeEvent(event: Stripe.Event): Promise<void> {
    if (
      event.type !== 'payment_intent.succeeded' &&
      event.type !== 'payment_intent.canceled'
    ) {
      return;
    }
    const intent = event.data.object;
    const bookingId = intent.metadata.bookingId;
    if (!bookingId) return;

    const exists = await this.prisma.booking.count({
      where: { id: bookingId },
    });
    if (exists) await this.applyPaymentIntent(intent, bookingId);
  }

  /** Idempotent: webhooks and syncPayment may both report the same intent. */
  private async applyPaymentIntent(
    intent: Stripe.PaymentIntent,
    bookingId: string,
  ): Promise<BookingForDetail> {
    const paymentMethod =
      typeof intent.payment_method === 'object' ? intent.payment_method : null;
    const paymentMethodLabel = paymentMethod
      ? describeCard(paymentMethod.card ?? null)
      : undefined;

    const paid = intent.status === 'succeeded';
    const cancelled = intent.status === 'canceled';

    if (paid || cancelled) {
      await this.settlePayment(bookingId, paid ? 'paid' : 'cancelled');
    }

    return this.prisma.booking.update({
      where: { id: bookingId },
      data: { paymentIntentId: intent.id, paymentMethodLabel },
      select: BOOKING_DETAIL_SELECT,
    });
  }

  /**
   * Moves an unpaid booking to its settled status and tells the people involved, in one
   * transaction: only the first report of an intent changes the status, so a repeated webhook
   * never notifies twice, and a failed notification lets Stripe's retry try both again.
   */
  private async settlePayment(bookingId: string, outcome: PaymentOutcome) {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.booking.updateMany({
        where: { id: bookingId, status: 'AWAITING_PAYMENT' },
        data:
          outcome === 'paid'
            ? { status: 'CONFIRMED', paidAt: new Date() }
            : { status: 'CANCELLED' },
      });
      if (count === 0) return;

      const booking = await tx.booking.findUniqueOrThrow({
        where: { id: bookingId },
        select: BOOKING_PARTIES_SELECT,
      });
      await this.notifications.notify(
        bookingNotifications(booking, outcome),
        tx,
      );
    });
  }

  private async insertWithUniqueReference(
    data: Omit<Prisma.BookingUncheckedCreateInput, 'reference'>,
  ) {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.prisma.booking.create({
          data: {
            ...data,
            reference: createBookingReference(
              new Date(data.startsAt),
              data.timeZone,
            ),
          },
          select: { id: true, reference: true },
        });
      } catch (error) {
        if (!isUniqueViolation(error) || attempt >= REFERENCE_ATTEMPTS) {
          throw error;
        }
      }
    }
  }

  private toDetail(booking: BookingForDetail): BookingDetailDto {
    const care = JSON.parse(
      this.encryption.decrypt(booking.careDetails),
    ) as BookingCareDetails;
    return toBookingDetail(booking, care);
  }
}

import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import Stripe from 'stripe';

import { getCategoryLabelFor } from '../auth/professional-options';
import { FieldEncryptionService } from '../common/crypto/field-encryption.service';
import type { Prisma } from '../generated/prisma/client';
import {
  type NotificationDelivery,
  NotificationsService,
} from '../notifications/notifications.service';
import { StripeService } from '../payments/stripe.service';
import { PrismaService } from '../prisma/prisma.service';
import { professionalName } from '../professionals/professional-name';
import { LISTED_PROFILE_WHERE } from '../professionals/profile-completion';
import {
  adminCancellationNotifications,
  BOOKING_PARTIES_SELECT,
  bookingNotifications,
  type BookingWithParties,
  cancellationNotifications,
  type PaymentOutcome,
  rescheduleNotifications,
} from './booking-notifications';
import {
  BOOKING_NOT_FOUND_MESSAGE,
  type BookingSlot,
  OPEN_BOOKING_STATUSES,
  overlappingSlotWhere,
  SCHEDULED_BOOKING_STATUSES,
  VISIBLE_BOOKING_STATUSES,
} from './booking-queries';
import {
  assertBookableSchedule,
  assertTimeRange,
  createBookingReference,
  FREE_CHANGE_HOURS,
  describeCard,
  getFreeChangeDeadline,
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
import type { CancelBookingDto } from './dto/cancel-booking.dto';
import type {
  BookingCareDetails,
  CreateBookingDto,
} from './dto/create-booking.dto';
import type { RescheduleBookingDto } from './dto/reschedule-booking.dto';

/** Enough for a month view. */
const MAX_SCHEDULE_RANGE_DAYS = 62;
const REFERENCE_ATTEMPTS = 3;
/** How long an unfinished checkout keeps its slot from other clients. */
const UNPAID_HOLD_MS = 30 * 60 * 1000;
const PROFESSIONAL_NOT_FOUND_MESSAGE = 'Professional not found.';
const PAYMENT_UNAVAILABLE_MESSAGE =
  "We couldn't reach the payment provider. You have not been charged.";
const SLOT_TAKEN_MESSAGE =
  'This professional is already booked at that time. Choose another time.';
const TIME_BLOCKED_MESSAGE =
  'This professional is not available at that time. Choose another time.';
const REFUND_FAILED_MESSAGE =
  "We couldn't refund the payment, so the booking was not cancelled.";
const ALREADY_CANCELLED_MESSAGE = 'This booking is already cancelled.';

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
    assertTimeRange(from, to, MAX_SCHEDULE_RANGE_DAYS);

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
    if (!professional?.hourlyRate || !professional.serviceCategory) {
      throw new NotFoundException(PROFESSIONAL_NOT_FOUND_MESSAGE);
    }
    const { serviceCategory } = professional;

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

    await this.releaseUnpaidHolds(clientId, dto, now);
    const booking = await this.reserveSlot({
      clientId,
      professionalId: dto.professionalId,
      serviceCategory,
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
          description: `${getCategoryLabelFor(serviceCategory)} with ${professionalName(professional)}`,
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

  async cancelBooking(
    clientId: string,
    reference: string,
    { refundExpected }: CancelBookingDto,
    now = new Date(),
  ): Promise<BookingDetailDto> {
    const booking = await this.findChangeableBooking(clientId, reference, now);
    const refundIntentId =
      booking.paidAt && now <= getFreeChangeDeadline(booking.startsAt)
        ? booking.paymentIntentId
        : null;
    if (refundExpected && !refundIntentId) {
      throw new ConflictException(
        'The free cancellation period for this booking has ended.',
      );
    }

    await this.closeBooking(
      booking.id,
      refundIntentId,
      cancellationNotifications,
      now,
    );
    return this.getBooking(clientId, reference);
  }

  /**
   * Admins can end any booking that is not over yet, even one under way. The free cancellation
   * period does not apply: the admin decides whether the client is refunded.
   */
  async cancelAsAdmin(
    reference: string,
    refund: boolean,
    now = new Date(),
  ): Promise<void> {
    const booking = await this.prisma.booking.findFirst({
      where: { reference, status: { in: VISIBLE_BOOKING_STATUSES } },
      select: {
        id: true,
        status: true,
        endsAt: true,
        paidAt: true,
        paymentIntentId: true,
      },
    });
    if (!booking) throw new NotFoundException(BOOKING_NOT_FOUND_MESSAGE);
    if (booking.status === 'CANCELLED') {
      throw new ConflictException(ALREADY_CANCELLED_MESSAGE);
    }
    if (
      !OPEN_BOOKING_STATUSES.includes(booking.status) ||
      booking.endsAt <= now
    ) {
      throw new ConflictException(
        'This booking is already over, so it can no longer be cancelled.',
      );
    }
    const refundIntentId =
      refund && booking.paidAt ? booking.paymentIntentId : null;
    if (refund && !refundIntentId) {
      throw new ConflictException('This booking has no payment to refund.');
    }

    await this.closeBooking(
      booking.id,
      refundIntentId,
      adminCancellationNotifications,
      now,
    );
  }

  /** Moves a booking with its length and price unchanged, so no money moves. */
  async rescheduleBooking(
    clientId: string,
    reference: string,
    { startsAt, timeZone }: RescheduleBookingDto,
    now = new Date(),
  ): Promise<BookingDetailDto> {
    const booking = await this.findChangeableBooking(clientId, reference, now);
    // A later deadline would let a client move a booking out, then cancel it for a full refund.
    if (now > getFreeChangeDeadline(booking.startsAt)) {
      throw new ConflictException(
        `Bookings can be rescheduled up to ${FREE_CHANGE_HOURS} hours before they start.`,
      );
    }
    if (startsAt.getTime() === booking.startsAt.getTime()) {
      throw new BadRequestException('Choose a different date or time.');
    }

    const professional = await this.prisma.professionalProfile.findFirst({
      where: { ...LISTED_PROFILE_WHERE, userId: booking.professionalId },
      select: { availableDays: true },
    });
    if (!professional) {
      throw new ConflictException(
        'This professional is not taking bookings right now.',
      );
    }

    const slot: BookingSlot = {
      professionalId: booking.professionalId,
      startsAt,
      endsAt: new Date(
        startsAt.getTime() +
          booking.endsAt.getTime() -
          booking.startsAt.getTime(),
      ),
    };
    assertBookableSchedule({
      ...slot,
      timeZone,
      availableDays: professional.availableDays,
      now,
    });

    await this.releaseUnpaidHolds(clientId, slot, now);
    await this.prisma.$transaction(async (tx) => {
      await this.lockFreeSlot(tx, slot, booking.id);

      const { count } = await tx.booking.updateMany({
        where: {
          id: booking.id,
          status: { in: OPEN_BOOKING_STATUSES },
          startsAt: booking.startsAt,
        },
        data: { startsAt: slot.startsAt, endsAt: slot.endsAt, timeZone },
      });
      if (count === 0) {
        throw new ConflictException(
          'This booking was just changed. Refresh and try again.',
        );
      }

      const parties = await tx.booking.findUniqueOrThrow({
        where: { id: booking.id },
        select: BOOKING_PARTIES_SELECT,
      });
      await this.notifications.notify(
        rescheduleNotifications(parties, booking.startsAt),
        tx,
      );
    });
    return this.getBooking(clientId, reference);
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

  /**
   * Refunds before updating the booking: a failed refund leaves the booking in place, and the
   * idempotency key makes a retry or a double click reuse the first refund.
   */
  private async closeBooking(
    id: string,
    refundIntentId: string | null,
    describe: (
      booking: BookingWithParties,
      refunded: boolean,
    ) => NotificationDelivery[],
    now: Date,
  ): Promise<void> {
    if (refundIntentId) await this.refundPayment(refundIntentId, id);

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.booking.updateMany({
        where: { id, status: { in: OPEN_BOOKING_STATUSES } },
        data: { status: 'CANCELLED', refundedAt: refundIntentId ? now : null },
      });
      if (count === 0) {
        // Someone else cancelled it without a refund in the meantime; the money still went back.
        if (refundIntentId) {
          await tx.booking.updateMany({
            where: { id, refundedAt: null },
            data: { refundedAt: now },
          });
        }
        return;
      }

      const parties = await tx.booking.findUniqueOrThrow({
        where: { id },
        select: BOOKING_PARTIES_SELECT,
      });
      await this.notifications.notify(
        describe(parties, refundIntentId !== null),
        tx,
      );
    });
  }

  /** The client's own booking, as long as it is neither cancelled nor under way. */
  private async findChangeableBooking(
    clientId: string,
    reference: string,
    now: Date,
  ) {
    const booking = await this.prisma.booking.findFirst({
      where: { clientId, reference, status: { in: VISIBLE_BOOKING_STATUSES } },
      select: {
        id: true,
        professionalId: true,
        status: true,
        startsAt: true,
        endsAt: true,
        paidAt: true,
        paymentIntentId: true,
      },
    });
    if (!booking) throw new NotFoundException(BOOKING_NOT_FOUND_MESSAGE);
    if (booking.status === 'CANCELLED') {
      throw new ConflictException(ALREADY_CANCELLED_MESSAGE);
    }
    if (
      !OPEN_BOOKING_STATUSES.includes(booking.status) ||
      booking.startsAt <= now
    ) {
      throw new ConflictException(
        'This booking has already started, so it can no longer be changed.',
      );
    }
    return booking;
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

  private async refundPayment(paymentIntentId: string, bookingId: string) {
    let refund: Stripe.Refund;
    try {
      refund = await this.stripe.client.refunds.create(
        {
          payment_intent: paymentIntentId,
          reason: 'requested_by_customer',
          metadata: { bookingId },
        },
        { idempotencyKey: `refund-${bookingId}` },
      );
    } catch (error) {
      if (
        error instanceof Stripe.errors.StripeError &&
        error.code === 'charge_already_refunded'
      ) {
        return;
      }
      this.logger.error('Refunding a booking failed', error);
      throw new BadGatewayException(REFUND_FAILED_MESSAGE);
    }
    if (refund.status === 'failed' || refund.status === 'canceled') {
      this.logger.error(`Refund ${refund.id} ended as ${refund.status}`);
      throw new BadGatewayException(REFUND_FAILED_MESSAGE);
    }
  }

  /**
   * Frees slots held by checkouts that were never paid: the client's own earlier attempt, or
   * anyone's after the hold runs out. The payment is cancelled first so it cannot succeed later.
   */
  private async releaseUnpaidHolds(
    clientId: string,
    slot: BookingSlot,
    now: Date,
  ) {
    const holds = await this.prisma.booking.findMany({
      where: {
        ...overlappingSlotWhere(slot),
        status: 'AWAITING_PAYMENT',
        OR: [
          { clientId, paymentIntentId: { not: null } },
          { createdAt: { lt: new Date(now.getTime() - UNPAID_HOLD_MS) } },
        ],
      },
      select: { id: true, paymentIntentId: true },
    });

    for (const { id, paymentIntentId } of holds) {
      if (paymentIntentId) await this.cancelPaymentIntent(paymentIntentId);
      await this.prisma.booking.deleteMany({ where: { id, paidAt: null } });
    }
  }

  private async cancelPaymentIntent(paymentIntentId: string) {
    try {
      await this.stripe.client.paymentIntents.cancel(paymentIntentId);
    } catch (error) {
      // Stripe refuses when the payment went through in the meantime, so the slot is taken.
      if (error instanceof Stripe.errors.StripeInvalidRequestError) {
        throw new ConflictException(SLOT_TAKEN_MESSAGE);
      }
      this.logger.error('Cancelling a PaymentIntent failed', error);
      throw new BadGatewayException(PAYMENT_UNAVAILABLE_MESSAGE);
    }
  }

  /**
   * Locks per professional until the transaction ends, so two clients cannot both take a slot.
   * A booking being moved may overlap its own old time.
   */
  private async lockFreeSlot(
    tx: Prisma.TransactionClient,
    slot: BookingSlot,
    movingBookingId?: string,
  ) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${slot.professionalId}, 0))`;

    const taken = await tx.booking.findFirst({
      where: {
        ...overlappingSlotWhere(slot),
        status: { not: 'CANCELLED' },
        ...(movingBookingId && { id: { not: movingBookingId } }),
      },
      select: { id: true },
    });
    if (taken) throw new ConflictException(SLOT_TAKEN_MESSAGE);

    const blocked = await tx.blockedTime.findFirst({
      where: overlappingSlotWhere(slot),
      select: { id: true },
    });
    if (blocked) throw new ConflictException(TIME_BLOCKED_MESSAGE);
  }

  private async reserveSlot(
    data: Omit<Prisma.BookingUncheckedCreateInput, 'reference'> & BookingSlot,
  ) {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.prisma.$transaction(async (tx) => {
          await this.lockFreeSlot(tx, data);
          return tx.booking.create({
            data: {
              ...data,
              reference: createBookingReference(data.startsAt, data.timeZone),
            },
            select: { id: true, reference: true },
          });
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

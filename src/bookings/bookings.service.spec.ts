import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import Stripe from 'stripe';

import type { FieldEncryptionService } from '../common/crypto/field-encryption.service';
import type { NotificationsService } from '../notifications/notifications.service';
import type { StripeService } from '../payments/stripe.service';
import type { PrismaService } from '../prisma/prisma.service';

// These import @nestjs/config, which Jest cannot load as ESM; the tests pass fakes instead.
jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../payments/stripe.service', () => ({ StripeService: class {} }));
jest.mock('../common/crypto/field-encryption.service', () => ({
  FieldEncryptionService: class {},
}));
jest.mock('../notifications/notifications.service', () => ({
  NotificationsService: class {},
}));
import { BookingsService } from './bookings.service';
import type { CreateBookingDto } from './dto/create-booking.dto';

/** Nested matchers are typed `any`; this keeps them out of the object literals. */
const containing = (expected: object): unknown =>
  expect.objectContaining(expected);

const CLIENT_ID = '11111111-1111-1111-1111-111111111111';
const PROFESSIONAL_ID = '22222222-2222-4222-8222-222222222222';
const BOOKING_ID = '33333333-3333-4333-8333-333333333333';
const NOW = new Date('2026-12-07T12:00:00.000Z');
const FROM = new Date('2026-12-07T05:00:00.000Z');
const TO = new Date('2026-12-14T05:00:00.000Z');

const care = {
  recipient: 'Jamie, 6',
  address: '1 Main St',
  city: 'Brooklyn, NY',
  zipCode: '11201',
  contactName: 'Sam Lee',
  contactPhone: '+1 202 555 0147',
  notes: '',
};

const dto: CreateBookingDto = {
  professionalId: PROFESSIONAL_ID,
  startsAt: new Date('2026-12-08T20:00:00.000Z'),
  endsAt: new Date('2026-12-09T00:00:00.000Z'),
  timeZone: 'America/New_York',
  care,
  confirmationTokenId: 'ctoken_123',
};

const bookingRecord = (status = 'CONFIRMED') => ({
  reference: 'AV-261208-ABCD',
  status,
  serviceCategory: 'childcare',
  serviceDetail: 'Nanny',
  location: 'At your home · Brooklyn, NY',
  startsAt: dto.startsAt,
  endsAt: dto.endsAt,
  timeZone: dto.timeZone,
  careDetails: `enc:${JSON.stringify(care)}`,
  hourlyRate: 20,
  careAmountCents: 8000,
  serviceFeeCents: 1000,
  totalCents: 9000,
  paymentMethodLabel: 'Visa ending in 4242',
  professional: {
    id: PROFESSIONAL_ID,
    email: 'pro@example.com',
    professionalProfile: { firstName: 'Grace', lastName: 'Okafor' },
  },
});

const intent = (status: string) => ({
  id: 'pi_123',
  status,
  client_secret: 'pi_123_secret',
  metadata: { bookingId: BOOKING_ID },
  payment_method: { card: { brand: 'visa', last4: '4242' } },
});

describe('BookingsService', () => {
  const prisma = {
    professionalProfile: { findFirst: jest.fn() },
    booking: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
    blockedTime: { findFirst: jest.fn() },
    $transaction: jest.fn(),
    $executeRaw: jest.fn(),
  };
  const notifications = { notify: jest.fn() };
  const paymentIntents = { create: jest.fn(), retrieve: jest.fn() };
  const refunds = { create: jest.fn() };
  const encryption = {
    encrypt: (value: string) => `enc:${value}`,
    decrypt: (value: string) => value.slice('enc:'.length),
  };
  const service = new BookingsService(
    prisma as unknown as PrismaService,
    { client: { paymentIntents, refunds } } as unknown as StripeService,
    encryption as unknown as FieldEncryptionService,
    notifications as unknown as NotificationsService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.professionalProfile.findFirst.mockResolvedValue({
      firstName: 'Grace',
      lastName: 'Okafor',
      serviceCategory: 'childcare',
      roleTitle: 'Nanny',
      hourlyRate: 20,
      availableDays: [2],
    });
    prisma.booking.findMany.mockResolvedValue([]);
    prisma.booking.create.mockResolvedValue({
      id: BOOKING_ID,
      reference: 'AV-261208-ABCD',
    });
    prisma.booking.update.mockResolvedValue(bookingRecord());
    prisma.booking.updateMany.mockResolvedValue({ count: 1 });
    prisma.$transaction.mockImplementation(
      (work: (tx: typeof prisma) => Promise<unknown>) => work(prisma),
    );
    prisma.booking.findUniqueOrThrow.mockResolvedValue({
      clientId: CLIENT_ID,
      professionalId: PROFESSIONAL_ID,
      startsAt: dto.startsAt,
      timeZone: dto.timeZone,
      totalCents: 9000,
      client: {
        email: 'sam@example.com',
        clientProfile: { fullName: 'Sam Lee' },
      },
      professional: {
        email: 'pro@example.com',
        professionalProfile: { firstName: 'Grace', lastName: 'Okafor' },
      },
    });
  });

  describe('getSchedule', () => {
    beforeEach(() => prisma.booking.findMany.mockResolvedValue([]));

    it('queries scheduled bookings starting in the range, earliest first', async () => {
      await service.getSchedule(CLIENT_ID, FROM, TO);

      expect(prisma.booking.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            clientId: CLIENT_ID,
            status: { in: ['PENDING', 'CONFIRMED', 'COMPLETED'] },
            startsAt: { gte: FROM, lt: TO },
          },
          orderBy: { startsAt: 'asc' },
        }),
      );
    });

    it('rejects empty, reversed and over-long ranges', async () => {
      const tooFar = new Date(FROM.getTime() + 63 * 24 * 60 * 60 * 1000);
      for (const [from, to] of [
        [TO, FROM],
        [FROM, FROM],
        [FROM, tooFar],
      ]) {
        await expect(
          service.getSchedule(CLIENT_ID, from, to),
        ).rejects.toBeInstanceOf(BadRequestException);
      }
      expect(prisma.booking.findMany).not.toHaveBeenCalled();
    });
  });

  describe('createBooking', () => {
    it('prices from the professional rate, encrypts care details and confirms on payment', async () => {
      paymentIntents.create.mockResolvedValue(intent('succeeded'));

      const result = await service.createBooking(CLIENT_ID, dto, NOW);

      expect(prisma.booking.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: containing({
            status: 'AWAITING_PAYMENT',
            careDetails: `enc:${JSON.stringify(care)}`,
            hourlyRate: 20,
            careAmountCents: 8000,
            totalCents: 9000,
          }),
        }),
      );
      expect(paymentIntents.create).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 9000,
          currency: 'usd',
          confirm: true,
          confirmation_token: 'ctoken_123',
          allowed_payment_method_types: ['card'],
        }),
        { idempotencyKey: `booking-${BOOKING_ID}` },
      );
      expect(prisma.booking.updateMany).toHaveBeenCalledWith({
        where: { id: BOOKING_ID, status: 'AWAITING_PAYMENT' },
        data: { status: 'CONFIRMED', paidAt: expect.any(Date) as unknown },
      });
      expect(notifications.notify).toHaveBeenCalledWith(
        [
          containing({ userId: CLIENT_ID, title: 'Booking confirmed' }),
          containing({
            userId: CLIENT_ID,
            category: 'PAYMENT',
            body: 'Your payment of $90.00 was processed successfully.',
          }),
          containing({
            userId: PROFESSIONAL_ID,
            title: 'New booking',
            body: 'Sam Lee booked you for Dec 8, 2026.',
          }),
        ],
        prisma,
      );
      expect(result).toMatchObject({
        paymentClientSecret: null,
        booking: {
          id: 'AV-261208-ABCD',
          status: 'confirmed',
          care,
          price: {
            hours: 4,
            hourlyRate: 20,
            care: 80,
            serviceFee: 10,
            total: 90,
          },
          paymentLabel: 'Visa ending in 4242',
        },
      });
    });

    it('returns the client secret when the card needs 3D Secure', async () => {
      paymentIntents.create.mockResolvedValue(intent('requires_action'));
      prisma.booking.update.mockResolvedValue(
        bookingRecord('AWAITING_PAYMENT'),
      );

      const result = await service.createBooking(CLIENT_ID, dto, NOW);

      expect(result.paymentClientSecret).toBe('pi_123_secret');
      expect(prisma.booking.updateMany).not.toHaveBeenCalled();
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('notifies once when the same payment is reported again', async () => {
      paymentIntents.create.mockResolvedValue(intent('succeeded'));
      prisma.booking.updateMany.mockResolvedValue({ count: 0 });

      await service.createBooking(CLIENT_ID, dto, NOW);

      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('removes the unpaid booking and explains a declined card', async () => {
      paymentIntents.create.mockRejectedValue(
        new Stripe.errors.StripeCardError({
          message: 'Your card was declined.',
          type: 'card_error',
        }),
      );

      await expect(service.createBooking(CLIENT_ID, dto, NOW)).rejects.toThrow(
        new BadRequestException('Your card was declined.'),
      );
      expect(prisma.booking.delete).toHaveBeenCalledWith({
        where: { id: BOOKING_ID },
      });
    });

    it('404s for a professional who is not listed, before charging anything', async () => {
      prisma.professionalProfile.findFirst.mockResolvedValue(null);

      await expect(
        service.createBooking(CLIENT_ID, dto, NOW),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.booking.create).not.toHaveBeenCalled();
      expect(paymentIntents.create).not.toHaveBeenCalled();
    });

    it('rejects a day the professional is not available, before charging anything', async () => {
      await expect(
        service.createBooking(
          CLIENT_ID,
          { ...dto, timeZone: 'Asia/Tokyo' },
          NOW,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(paymentIntents.create).not.toHaveBeenCalled();
    });
  });

  describe('syncPayment', () => {
    it('reports a card that was not authorized', async () => {
      prisma.booking.findFirst.mockResolvedValue({
        id: BOOKING_ID,
        paymentIntentId: 'pi_123',
      });
      paymentIntents.retrieve.mockResolvedValue(
        intent('requires_payment_method'),
      );
      prisma.booking.update.mockResolvedValue(
        bookingRecord('AWAITING_PAYMENT'),
      );

      await expect(
        service.syncPayment(CLIENT_ID, 'AV-261208-ABCD'),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('cancelAsAdmin', () => {
    const REFERENCE = 'AV-261208-ABCD';
    const DURING = new Date('2026-12-08T21:00:00.000Z');
    const open = {
      id: BOOKING_ID,
      status: 'CONFIRMED',
      endsAt: dto.endsAt,
      paidAt: NOW,
      paymentIntentId: 'pi_123',
    };

    beforeEach(() => {
      prisma.booking.findFirst.mockResolvedValue(open);
      refunds.create.mockResolvedValue({ id: 're_1', status: 'succeeded' });
    });

    it('refunds in full, even once the care has started, and tells both people', async () => {
      await service.cancelAsAdmin(REFERENCE, true, DURING);

      expect(refunds.create).toHaveBeenCalledWith(
        containing({ payment_intent: 'pi_123' }),
        { idempotencyKey: `refund-${BOOKING_ID}` },
      );
      expect(prisma.booking.updateMany).toHaveBeenCalledWith({
        where: { id: BOOKING_ID, status: { in: ['PENDING', 'CONFIRMED'] } },
        data: { status: 'CANCELLED', refundedAt: DURING },
      });
      expect(notifications.notify).toHaveBeenCalledWith(
        [
          containing({ userId: CLIENT_ID, title: 'Booking cancelled' }),
          containing({ userId: CLIENT_ID, title: 'Refund issued' }),
          containing({ userId: PROFESSIONAL_ID, title: 'Booking cancelled' }),
        ],
        prisma,
      );
    });

    it('keeps the payment when the admin chooses not to refund', async () => {
      await service.cancelAsAdmin(REFERENCE, false, NOW);

      expect(refunds.create).not.toHaveBeenCalled();
      expect(prisma.booking.updateMany).toHaveBeenCalledWith(
        containing({ data: { status: 'CANCELLED', refundedAt: null } }),
      );
      expect(notifications.notify).toHaveBeenCalledWith(
        [
          containing({ userId: CLIENT_ID }),
          containing({ userId: PROFESSIONAL_ID }),
        ],
        prisma,
      );
    });

    it('leaves the booking in place when the refund fails', async () => {
      refunds.create.mockResolvedValue({ id: 're_1', status: 'failed' });

      await expect(
        service.cancelAsAdmin(REFERENCE, true, NOW),
      ).rejects.toBeInstanceOf(BadGatewayException);
      expect(prisma.booking.updateMany).not.toHaveBeenCalled();
    });

    it('records the refund when someone else cancelled in the meantime', async () => {
      prisma.booking.updateMany.mockResolvedValue({ count: 0 });

      await service.cancelAsAdmin(REFERENCE, true, NOW);

      expect(prisma.booking.updateMany).toHaveBeenLastCalledWith({
        where: { id: BOOKING_ID, refundedAt: null },
        data: { refundedAt: NOW },
      });
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it.each([
      ['already cancelled', { status: 'CANCELLED' }, NOW],
      ['over', {}, dto.endsAt],
      ['unpaid but asked to refund', { paidAt: null }, NOW],
    ])('refuses a booking that is %s', async (_, changes, now) => {
      prisma.booking.findFirst.mockResolvedValue({ ...open, ...changes });

      await expect(
        service.cancelAsAdmin(REFERENCE, true, now),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(refunds.create).not.toHaveBeenCalled();
      expect(prisma.booking.updateMany).not.toHaveBeenCalled();
    });

    it('404s for an unknown reference', async () => {
      prisma.booking.findFirst.mockResolvedValue(null);

      await expect(
        service.cancelAsAdmin(REFERENCE, true, NOW),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('getBooking', () => {
    it('never returns bookings awaiting payment', async () => {
      prisma.booking.findFirst.mockResolvedValue(null);

      await expect(
        service.getBooking(CLIENT_ID, 'AV-261208-ABCD'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.booking.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: containing({
            status: { in: ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'] },
          }),
        }),
      );
    });
  });
});

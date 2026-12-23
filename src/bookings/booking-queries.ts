import type { Prisma } from '../generated/prisma/client';
import type { BookingStatus } from '../generated/prisma/enums';

export const BOOKING_NOT_FOUND_MESSAGE = 'Booking not found.';

/** Checkout creates a booking before the card is charged; it stays out of sight until paid. */
export const VISIBLE_BOOKING_STATUSES: BookingStatus[] = [
  'PENDING',
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED',
];

export const SCHEDULED_BOOKING_STATUSES: BookingStatus[] = [
  'PENDING',
  'CONFIRMED',
  'COMPLETED',
];

/** Bookings that have not happened yet, so they can still be cancelled. */
export const OPEN_BOOKING_STATUSES: BookingStatus[] = ['PENDING', 'CONFIRMED'];

export interface BookingSlot {
  professionalId: string;
  startsAt: Date;
  endsAt: Date;
}

/** Matches bookings and blocked time alike. Back-to-back slots do not overlap. */
export const overlappingSlotWhere = ({
  professionalId,
  startsAt,
  endsAt,
}: BookingSlot) =>
  ({
    professionalId,
    startsAt: { lt: endsAt },
    endsAt: { gt: startsAt },
  }) satisfies Prisma.BookingWhereInput & Prisma.BlockedTimeWhereInput;

/** Pending and confirmed bookings that have not ended yet. Mirrors isUpcoming in the client. */
export const upcomingBookingsWhere = (clientId: string, now: Date) => ({
  clientId,
  status: { in: OPEN_BOOKING_STATUSES },
  endsAt: { gt: now },
});

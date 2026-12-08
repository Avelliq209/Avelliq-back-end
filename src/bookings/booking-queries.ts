import type { BookingStatus } from '../generated/prisma/enums';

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

/** Pending and confirmed bookings that have not ended yet. Mirrors isUpcoming in the client. */
export const upcomingBookingsWhere = (clientId: string, now: Date) => ({
  clientId,
  status: { in: ['PENDING' as const, 'CONFIRMED' as const] },
  endsAt: { gt: now },
});

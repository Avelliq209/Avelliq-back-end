import type { Prisma } from '../generated/prisma/client';
import { Role } from '../generated/prisma/enums';
import {
  BOOKING_PARTIES_SELECT,
  bookingStatus,
  toBookingParties,
} from './admin-booking-mappers';
import {
  displayName,
  USER_ROW_SELECT,
  VERIFICATION_BY_STATUS,
} from './admin-mappers';
import { REVIEW_STATUS } from './admin-review-mappers';
import type { AdminActivityDto } from './dto/admin-response.dto';

/** Null when there is nothing to compare with. */
export const percentChange = (current: number, previous: number) =>
  previous === 0 ? null : Math.round(((current - previous) / previous) * 100);

export const ACTIVITY_BOOKING_SELECT = {
  ...BOOKING_PARTIES_SELECT,
  status: true,
  startsAt: true,
  endsAt: true,
  createdAt: true,
} satisfies Prisma.BookingSelect;

export const ACTIVITY_PAYMENT_SELECT = {
  ...BOOKING_PARTIES_SELECT,
  totalCents: true,
  paidAt: true,
  refundedAt: true,
} satisfies Prisma.BookingSelect;

export const ACTIVITY_USER_SELECT = {
  ...USER_ROW_SELECT,
  professionalProfile: {
    select: {
      ...USER_ROW_SELECT.professionalProfile.select,
      applicationStatus: true,
    },
  },
} satisfies Prisma.UserSelect;

export const ACTIVITY_REVIEW_SELECT = {
  id: true,
  rating: true,
  status: true,
  createdAt: true,
  booking: { select: BOOKING_PARTIES_SELECT },
} satisfies Prisma.ReviewSelect;

type BookingRow = Prisma.BookingGetPayload<{
  select: typeof ACTIVITY_BOOKING_SELECT;
}>;
type PaymentRow = Prisma.BookingGetPayload<{
  select: typeof ACTIVITY_PAYMENT_SELECT;
}>;
type UserRow = Prisma.UserGetPayload<{ select: typeof ACTIVITY_USER_SELECT }>;
type ReviewRow = Prisma.ReviewGetPayload<{
  select: typeof ACTIVITY_REVIEW_SELECT;
}>;

export function bookingActivity(row: BookingRow, now: Date): AdminActivityDto {
  const { id, service, client } = toBookingParties(row);
  return {
    kind: 'booking',
    id: `booking-${id}`,
    name: client,
    service,
    status: bookingStatus(row, now),
    at: row.createdAt.toISOString(),
  };
}

export function paymentActivity(row: PaymentRow): AdminActivityDto[] {
  if (!row.paidAt) return [];
  const { id, client } = toBookingParties(row);
  return [
    {
      kind: 'payment',
      id: `payment-${id}`,
      name: client,
      amountCents: row.totalCents,
      status: row.refundedAt ? 'refunded' : 'paid',
      at: row.paidAt.toISOString(),
    },
  ];
}

export function userActivity(row: UserRow): AdminActivityDto {
  const event = {
    id: `user-${row.id}`,
    name: displayName(row),
    at: row.createdAt.toISOString(),
  };
  if (row.role === Role.PROFESSIONAL && row.professionalProfile) {
    const { applicationStatus } = row.professionalProfile;
    return {
      ...event,
      kind: 'application',
      status: VERIFICATION_BY_STATUS[applicationStatus],
    };
  }
  return {
    ...event,
    kind: 'registration',
    status: row.emailVerifiedAt ? 'active' : 'pending',
  };
}

export function reviewActivity(row: ReviewRow): AdminActivityDto {
  return {
    kind: 'review',
    id: `review-${row.id}`,
    name: toBookingParties(row.booking).client,
    rating: row.rating,
    status: REVIEW_STATUS[row.status],
    at: row.createdAt.toISOString(),
  };
}

/** ISO timestamps sort as text. */
export const latestActivity = (events: AdminActivityDto[], limit: number) =>
  [...events].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);

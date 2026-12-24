import type { ServiceCategory } from '../auth/professional-options';
import {
  OPEN_BOOKING_STATUSES,
  SCHEDULED_BOOKING_STATUSES,
  VISIBLE_BOOKING_STATUSES,
} from '../bookings/booking-queries';
import {
  matchesBooking,
  matchesBookingClient,
} from '../bookings/booking-search';
import { insensitive, searchWords } from '../common/search/search-words';
import type { Prisma } from '../generated/prisma/client';
import { professionalName } from '../professionals/professional-name';
import { joinedSince } from './admin-mappers';
import type {
  AdminBookingsSearchDto,
  AdminBookingStatus,
} from './dto/admin-query.dto';
import type {
  AdminBookingDetailDto,
  AdminBookingPartiesDto,
  AdminBookingSummaryDto,
} from './dto/admin-response.dto';

const HOUR_MS = 3_600_000;

/**
 * Paid bookings stay CONFIRMED in the database and move on with the clock, so the dates decide
 * what admins see. Every visible booking matches exactly one status.
 */
export function bookingStatusWhere(
  status: AdminBookingStatus,
  now: Date,
): Prisma.BookingWhereInput {
  switch (status) {
    case 'upcoming':
      return { status: { in: OPEN_BOOKING_STATUSES }, startsAt: { gt: now } };
    case 'in-progress':
      return {
        status: { in: OPEN_BOOKING_STATUSES },
        startsAt: { lte: now },
        endsAt: { gt: now },
      };
    case 'completed':
      return {
        OR: [
          { status: 'COMPLETED' },
          {
            status: { in: SCHEDULED_BOOKING_STATUSES },
            endsAt: { lte: now },
          },
        ],
      };
    case 'cancelled':
      return { status: 'CANCELLED' };
  }
}

export function bookingStatus(
  {
    status,
    startsAt,
    endsAt,
  }: Pick<AdminBookingRow, 'status' | 'startsAt' | 'endsAt'>,
  now: Date,
): AdminBookingStatus {
  if (status === 'CANCELLED') return 'cancelled';
  if (status === 'COMPLETED' || endsAt <= now) return 'completed';
  return startsAt <= now ? 'in-progress' : 'upcoming';
}

export const matchesAdminBooking = (
  word: string,
): Prisma.BookingWhereInput[] => [
  ...matchesBooking(word),
  matchesBookingClient(word),
  {
    professional: {
      professionalProfile: {
        is: {
          OR: [
            { firstName: insensitive(word) },
            { lastName: insensitive(word) },
          ],
        },
      },
    },
  },
];

export function buildBookingWhere(
  { query, status, booked }: AdminBookingsSearchDto,
  now: Date,
): Prisma.BookingWhereInput {
  const conditions: Prisma.BookingWhereInput[] = [
    { status: { in: VISIBLE_BOOKING_STATUSES } },
    ...searchWords(query?.replaceAll('#', '')).map((word) => ({
      OR: matchesAdminBooking(word),
    })),
  ];
  if (status) conditions.push(bookingStatusWhere(status, now));
  if (booked) conditions.push({ createdAt: { gte: joinedSince(booked, now) } });

  return { AND: conditions };
}

export const BOOKING_PARTIES_SELECT = {
  reference: true,
  serviceCategory: true,
  client: {
    select: { email: true, clientProfile: { select: { fullName: true } } },
  },
  professional: {
    select: {
      email: true,
      professionalProfile: { select: { firstName: true, lastName: true } },
    },
  },
} satisfies Prisma.BookingSelect;

export const ADMIN_BOOKING_SELECT = {
  ...BOOKING_PARTIES_SELECT,
  status: true,
  startsAt: true,
  endsAt: true,
  totalCents: true,
  createdAt: true,
} satisfies Prisma.BookingSelect;

/** Leaves out the encrypted care details: they hold household and health notes. */
export const ADMIN_BOOKING_DETAIL_SELECT = {
  ...ADMIN_BOOKING_SELECT,
  serviceDetail: true,
  location: true,
  hourlyRate: true,
  careAmountCents: true,
  serviceFeeCents: true,
  paymentMethodLabel: true,
  paidAt: true,
  refundedAt: true,
} satisfies Prisma.BookingSelect;

type AdminBookingRow = Prisma.BookingGetPayload<{
  select: typeof ADMIN_BOOKING_SELECT;
}>;

type AdminBookingDetailRow = Prisma.BookingGetPayload<{
  select: typeof ADMIN_BOOKING_DETAIL_SELECT;
}>;

export function toBookingParties(
  row: Prisma.BookingGetPayload<{ select: typeof BOOKING_PARTIES_SELECT }>,
): AdminBookingPartiesDto {
  const profile = row.professional.professionalProfile;

  return {
    id: row.reference,
    service: row.serviceCategory as ServiceCategory,
    client: row.client.clientProfile?.fullName ?? row.client.email,
    professional: profile ? professionalName(profile) : row.professional.email,
  };
}

export function toAdminBooking(
  row: AdminBookingRow,
  now: Date,
): AdminBookingSummaryDto {
  return {
    ...toBookingParties(row),
    totalCents: row.totalCents,
    status: bookingStatus(row, now),
    bookedAt: row.createdAt.toISOString(),
  };
}

export function toAdminBookingDetail(
  row: AdminBookingDetailRow,
  now: Date,
): AdminBookingDetailDto {
  return {
    ...toAdminBooking(row, now),
    serviceDetail: row.serviceDetail,
    location: row.location,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    hours: (row.endsAt.getTime() - row.startsAt.getTime()) / HOUR_MS,
    hourlyRate: row.hourlyRate,
    careAmountCents: row.careAmountCents,
    serviceFeeCents: row.serviceFeeCents,
    paymentMethod: row.paymentMethodLabel,
    paidAt: row.paidAt?.toISOString() ?? null,
    refundedAt: row.refundedAt?.toISOString() ?? null,
  };
}

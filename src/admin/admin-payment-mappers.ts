import { insensitive, searchWords } from '../common/search/search-words';
import type { Prisma } from '../generated/prisma/client';
import {
  BOOKING_PARTIES_SELECT,
  matchesAdminBooking,
  toBookingParties,
} from './admin-booking-mappers';
import { joinedSince } from './admin-mappers';
import type {
  AdminPaymentsSearchDto,
  AdminPaymentStatus,
} from './dto/admin-query.dto';
import type { AdminPaymentDto } from './dto/admin-response.dto';

/** Each booking has one payment, and refunds always return all of it. Every booking matches exactly one status. */
export const PAYMENT_STATUS_WHERE = {
  paid: { paidAt: { not: null }, refundedAt: null },
  pending: { paidAt: null, status: { not: 'CANCELLED' } },
  refunded: { refundedAt: { not: null } },
  failed: { paidAt: null, refundedAt: null, status: 'CANCELLED' },
} satisfies Record<AdminPaymentStatus, Prisma.BookingWhereInput>;

export const ADMIN_PAYMENT_SELECT = {
  ...BOOKING_PARTIES_SELECT,
  status: true,
  totalCents: true,
  paymentIntentId: true,
  paymentMethodLabel: true,
  paidAt: true,
  refundedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.BookingSelect;

type AdminPaymentRow = Prisma.BookingGetPayload<{
  select: typeof ADMIN_PAYMENT_SELECT;
}>;

export function buildPaymentWhere(
  { query, status, created }: AdminPaymentsSearchDto,
  now: Date,
): Prisma.BookingWhereInput {
  const conditions: Prisma.BookingWhereInput[] = searchWords(
    query?.replaceAll('#', ''),
  ).map((word) => ({
    OR: [...matchesAdminBooking(word), { paymentIntentId: insensitive(word) }],
  }));
  if (status) conditions.push(PAYMENT_STATUS_WHERE[status]);
  if (created) {
    conditions.push({ createdAt: { gte: joinedSince(created, now) } });
  }

  return { AND: conditions };
}

function paymentStatus({
  status,
  paidAt,
  refundedAt,
}: AdminPaymentRow): AdminPaymentStatus {
  if (refundedAt) return 'refunded';
  if (paidAt) return 'paid';
  return status === 'CANCELLED' ? 'failed' : 'pending';
}

export function toAdminPayment(row: AdminPaymentRow): AdminPaymentDto {
  const status = paymentStatus(row);

  return {
    ...toBookingParties(row),
    amountCents: row.totalCents,
    status,
    method: row.paymentMethodLabel,
    stripePaymentId: row.paymentIntentId,
    createdAt: row.createdAt.toISOString(),
    paidAt: row.paidAt?.toISOString() ?? null,
    refundedAt: row.refundedAt?.toISOString() ?? null,
    // An unpaid booking never changes again once its payment is cancelled.
    failedAt: status === 'failed' ? row.updatedAt.toISOString() : null,
  };
}

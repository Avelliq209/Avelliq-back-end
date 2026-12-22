import type { Prisma } from '../../generated/prisma/client';
import {
  REVIEW_SELECT,
  type ReviewDto,
  toReview,
} from '../../reviews/dto/review.dto';
import { getFreeChangeDeadline } from '../booking-rules';
import {
  BOOKING_SUMMARY_SELECT,
  type BookingSummaryDto,
  toBookingSummary,
} from './booking-summary.dto';
import type { BookingCareDetails } from './create-booking.dto';

const CENTS_PER_DOLLAR = 100;

export class BookingPriceDto {
  hours: number;
  /** All amounts are US dollars. */
  hourlyRate: number;
  care: number;
  serviceFee: number;
  total: number;
}

export class BookingDetailDto implements BookingSummaryDto {
  id: string;
  status: BookingSummaryDto['status'];
  serviceCategory: string;
  serviceDetail: string;
  location: string;
  startsAt: string;
  endsAt: string;
  professional: BookingSummaryDto['professional'];
  timeZone: string;
  care: BookingCareDetails;
  price: BookingPriceDto;
  paymentLabel: string;
  /** ISO time the card was charged; null until the payment succeeds. */
  paidAt: string | null;
  /** ISO time the payment was returned in full; null when it was not refunded. */
  refundedAt: string | null;
  /** Last ISO time cancelling still returns the payment; null when nothing was charged. */
  refundableUntil: string | null;
  /** Last ISO time the booking can move to another date or time. */
  reschedulableUntil: string;
  /** The client's review of this booking; null until they leave one. */
  review: ReviewDto | null;
}

export const BOOKING_DETAIL_SELECT = {
  ...BOOKING_SUMMARY_SELECT,
  timeZone: true,
  careDetails: true,
  hourlyRate: true,
  careAmountCents: true,
  serviceFeeCents: true,
  totalCents: true,
  paymentMethodLabel: true,
  paidAt: true,
  refundedAt: true,
  review: { select: REVIEW_SELECT },
} satisfies Prisma.BookingSelect;

export type BookingForDetail = Prisma.BookingGetPayload<{
  select: typeof BOOKING_DETAIL_SELECT;
}>;

const toDollars = (cents: number) => cents / CENTS_PER_DOLLAR;

export function toBookingDetail(
  booking: BookingForDetail,
  care: BookingCareDetails,
): BookingDetailDto {
  const freeChangeDeadline = getFreeChangeDeadline(
    booking.startsAt,
  ).toISOString();
  const hours =
    (booking.endsAt.getTime() - booking.startsAt.getTime()) / 3_600_000;

  return {
    ...toBookingSummary(booking),
    timeZone: booking.timeZone,
    care,
    price: {
      hours,
      hourlyRate: booking.hourlyRate,
      care: toDollars(booking.careAmountCents),
      serviceFee: toDollars(booking.serviceFeeCents),
      total: toDollars(booking.totalCents),
    },
    paymentLabel: booking.paymentMethodLabel,
    paidAt: booking.paidAt?.toISOString() ?? null,
    refundedAt: booking.refundedAt?.toISOString() ?? null,
    refundableUntil: booking.paidAt ? freeChangeDeadline : null,
    reschedulableUntil: freeChangeDeadline,
    review: booking.review && toReview(booking.review),
  };
}

export class CreateBookingResultDto {
  booking: BookingDetailDto;
  /** Set when the card needs extra authentication (3D Secure); pass it to stripe.handleNextAction. */
  paymentClientSecret: string | null;
}

import { insensitive, searchWords } from '../common/search/search-words';
import type { Prisma } from '../generated/prisma/client';
import type { ReviewStatus } from '../generated/prisma/enums';
import { REVIEW_SELECT, toReview } from '../reviews/dto/review.dto';
import {
  BOOKING_PARTIES_SELECT,
  matchesAdminBooking,
  toBookingParties,
} from './admin-booking-mappers';
import type {
  AdminReviewsSearchDto,
  AdminReviewStatus,
} from './dto/admin-query.dto';
import type { AdminReviewDto } from './dto/admin-response.dto';

export const STORED_REVIEW_STATUS = {
  flagged: 'FLAGGED',
  published: 'PUBLISHED',
  hidden: 'HIDDEN',
} satisfies Record<AdminReviewStatus, ReviewStatus>;

export const REVIEW_STATUS = {
  FLAGGED: 'flagged',
  PUBLISHED: 'published',
  HIDDEN: 'hidden',
} satisfies Record<ReviewStatus, AdminReviewStatus>;

/** The enum lists FLAGGED first, so reported reviews lead, then published, then hidden. */
export const REVIEW_QUEUE_ORDER = [
  { status: 'asc' },
  { createdAt: 'desc' },
  { id: 'asc' },
] satisfies Prisma.ReviewOrderByWithRelationInput[];

export const ADMIN_REVIEW_SELECT = {
  ...REVIEW_SELECT,
  status: true,
  reportReason: true,
  reportedAt: true,
  moderatedAt: true,
  booking: { select: BOOKING_PARTIES_SELECT },
} satisfies Prisma.ReviewSelect;

type AdminReviewRow = Prisma.ReviewGetPayload<{
  select: typeof ADMIN_REVIEW_SELECT;
}>;

export function buildReviewWhere({
  query,
  rating,
  status,
}: AdminReviewsSearchDto): Prisma.ReviewWhereInput {
  return {
    rating,
    status: status && STORED_REVIEW_STATUS[status],
    AND: searchWords(query?.replaceAll('#', '')).map((word) => ({
      OR: [
        { comment: insensitive(word) },
        { booking: { OR: matchesAdminBooking(word) } },
      ],
    })),
  };
}

export function toAdminReview(row: AdminReviewRow): AdminReviewDto {
  const { id: bookingId, ...parties } = toBookingParties(row.booking);

  return {
    ...toReview(row),
    ...parties,
    bookingId,
    status: REVIEW_STATUS[row.status],
    report:
      row.reportReason && row.reportedAt
        ? { reason: row.reportReason, at: row.reportedAt.toISOString() }
        : null,
    moderatedAt: row.moderatedAt?.toISOString() ?? null,
  };
}

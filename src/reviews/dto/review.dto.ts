import type { Prisma } from '../../generated/prisma/client';

export class ReviewReplyDto {
  text: string;
  postedAt: string;
}

export class ReviewDto {
  id: string;
  /** Whole stars, 1 to 5. */
  rating: number;
  /** May be empty: only the rating is required. */
  comment: string;
  createdAt: string;
  reply: ReviewReplyDto | null;
}

/** A review as anyone viewing the professional's profile sees it. */
export class PublicReviewDto extends ReviewDto {
  /** First name and last initial, e.g. "Emily C."; reviewers stay partly anonymous. */
  author: string;
}

/** A review as the professional who received it sees it. */
export class ReceivedReviewDto extends ReviewDto {
  client: { id: string; fullName: string };
  bookingReference: string;
  serviceCategory: string;
  serviceDetail: string;
  /** The professional's own report: open until an admin decides, then closed. */
  report: 'open' | 'closed' | null;
}

export class ReviewPageDto<T extends ReviewDto> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

export class RatingCountsDto {
  /** Number of reviews for each star value. */
  counts: Record<number, number>;
}

export const REVIEW_SELECT = {
  id: true,
  rating: true,
  comment: true,
  reply: true,
  repliedAt: true,
  createdAt: true,
} satisfies Prisma.ReviewSelect;

const CLIENT_NAME_SELECT = {
  id: true,
  clientProfile: { select: { fullName: true } },
} satisfies Prisma.UserSelect;

export const PUBLIC_REVIEW_SELECT = {
  ...REVIEW_SELECT,
  booking: { select: { client: { select: CLIENT_NAME_SELECT } } },
} satisfies Prisma.ReviewSelect;

export const RECEIVED_REVIEW_SELECT = {
  ...REVIEW_SELECT,
  status: true,
  reportedAt: true,
  booking: {
    select: {
      reference: true,
      serviceCategory: true,
      serviceDetail: true,
      client: { select: CLIENT_NAME_SELECT },
    },
  },
} satisfies Prisma.ReviewSelect;

type ReviewRecord = Prisma.ReviewGetPayload<{ select: typeof REVIEW_SELECT }>;
type PublicReviewRecord = Prisma.ReviewGetPayload<{
  select: typeof PUBLIC_REVIEW_SELECT;
}>;
type ReceivedReviewRecord = Prisma.ReviewGetPayload<{
  select: typeof RECEIVED_REVIEW_SELECT;
}>;

const UNNAMED_CLIENT = 'Avelliq client';

function publicName(fullName: string | undefined): string {
  const [first, ...rest] = fullName?.trim().split(/\s+/) ?? [];
  if (!first) return UNNAMED_CLIENT;
  const lastInitial = rest.at(-1)?.charAt(0).toUpperCase();
  return lastInitial ? `${first} ${lastInitial}.` : first;
}

export const toReview = (review: ReviewRecord): ReviewDto => ({
  id: review.id,
  rating: review.rating,
  comment: review.comment,
  createdAt: review.createdAt.toISOString(),
  reply:
    review.reply && review.repliedAt
      ? { text: review.reply, postedAt: review.repliedAt.toISOString() }
      : null,
});

export const toPublicReview = (
  review: PublicReviewRecord,
): PublicReviewDto => ({
  ...toReview(review),
  author: publicName(review.booking.client.clientProfile?.fullName),
});

function reportState({
  status,
  reportedAt,
}: Pick<ReceivedReviewRecord, 'status' | 'reportedAt'>) {
  if (!reportedAt) return null;
  return status === 'FLAGGED' ? 'open' : 'closed';
}

export const toReceivedReview = ({
  booking,
  ...review
}: ReceivedReviewRecord): ReceivedReviewDto => ({
  ...toReview(review),
  client: {
    id: booking.client.id,
    fullName: booking.client.clientProfile?.fullName ?? UNNAMED_CLIENT,
  },
  bookingReference: booking.reference,
  serviceCategory: booking.serviceCategory,
  serviceDetail: booking.serviceDetail,
  report: reportState(review),
});

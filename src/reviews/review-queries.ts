import type { Prisma } from '../generated/prisma/client';

export const REVIEW_NOT_FOUND_MESSAGE = 'Review not found.';

/** Reviews an admin hid are left out of profiles, ratings and the professional's own list. */
export const VISIBLE_REVIEW_WHERE = {
  status: { not: 'HIDDEN' },
} satisfies Prisma.ReviewWhereInput;

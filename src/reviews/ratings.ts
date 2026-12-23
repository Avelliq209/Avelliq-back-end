import type { PrismaService } from '../prisma/prisma.service';
import { VISIBLE_REVIEW_WHERE } from './review-queries';

export interface ProfessionalRating {
  /** Average stars to one decimal; null until the first review. */
  rating: number | null;
  reviewCount: number;
}

const UNRATED: ProfessionalRating = { rating: null, reviewCount: 0 };

/** To one decimal; null without any reviews. */
export const roundRating = (average: number | null) =>
  average === null ? null : Math.round(average * 10) / 10;

/** Ratings for a page of professionals in one query. */
export async function findRatings(
  prisma: PrismaService,
  professionalIds: string[],
): Promise<(professionalId: string) => ProfessionalRating> {
  const groups = await prisma.review.groupBy({
    by: ['professionalId'],
    where: { ...VISIBLE_REVIEW_WHERE, professionalId: { in: professionalIds } },
    _avg: { rating: true },
    _count: { _all: true },
  });
  const ratings = new Map<string, ProfessionalRating>(
    groups.map(({ professionalId, _avg, _count }) => [
      professionalId,
      {
        rating: roundRating(_avg.rating),
        reviewCount: _count._all,
      },
    ]),
  );
  return (professionalId) => ratings.get(professionalId) ?? UNRATED;
}

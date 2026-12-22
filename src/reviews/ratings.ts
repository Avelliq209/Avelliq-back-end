import type { PrismaService } from '../prisma/prisma.service';

export interface ProfessionalRating {
  /** Average stars to one decimal; null until the first review. */
  rating: number | null;
  reviewCount: number;
}

const UNRATED: ProfessionalRating = { rating: null, reviewCount: 0 };

/** Ratings for a page of professionals in one query. */
export async function findRatings(
  prisma: PrismaService,
  professionalIds: string[],
): Promise<(professionalId: string) => ProfessionalRating> {
  const groups = await prisma.review.groupBy({
    by: ['professionalId'],
    where: { professionalId: { in: professionalIds } },
    _avg: { rating: true },
    _count: { _all: true },
  });
  const ratings = new Map<string, ProfessionalRating>(
    groups.map(({ professionalId, _avg, _count }) => [
      professionalId,
      {
        rating: _avg.rating === null ? null : Math.round(_avg.rating * 10) / 10,
        reviewCount: _count._all,
      },
    ]),
  );
  return (professionalId) => ratings.get(professionalId) ?? UNRATED;
}

import { insensitive, searchWords } from '../common/search/search-words';
import type { Prisma } from '../generated/prisma/client';
import {
  EXPERIENCE_BANDS,
  type SearchProfessionalsQueryDto,
  type SearchSort,
} from './dto/search-professionals-query.dto';
import { LISTED_PROFILE_WHERE } from './profile-completion';

type ProfileWhere = Prisma.ProfessionalProfileWhereInput;

const SEARCHABLE_FIELDS = [
  'firstName',
  'lastName',
  'roleTitle',
  'careType',
] as const;

/** One alternative per searchable field; combine them with OR. */
export const matchesProfile = (word: string): ProfileWhere[] =>
  SEARCHABLE_FIELDS.map((field) => ({ [field]: insensitive(word) }));

/** Every word must appear in the name, role or care type. */
const matchesQuery = (q: string | undefined): ProfileWhere[] =>
  searchWords(q).map((word) => ({ OR: matchesProfile(word) }));

/** Mirrors displayServiceArea: an empty service area is shown as "city, state". */
function matchesArea(area: string | undefined): ProfileWhere[] {
  if (!area) return [];
  const separator = area.lastIndexOf(', ');
  const fallback: ProfileWhere[] =
    separator > 0
      ? [
          {
            serviceArea: '',
            city: area.slice(0, separator),
            state: area.slice(separator + 2),
          },
        ]
      : [];
  return [{ OR: [{ serviceArea: area }, ...fallback] }];
}

export function buildSearchWhere(
  query: SearchProfessionalsQueryDto,
): ProfileWhere {
  const conditions: ProfileWhere[] = [
    LISTED_PROFILE_WHERE,
    { serviceCategory: query.category },
    ...matchesQuery(query.q),
    ...matchesArea(query.area),
  ];

  if (query.day !== undefined) {
    conditions.push({ availableDays: { has: query.day } });
  }
  if (query.careTypes?.length) {
    conditions.push({ careType: { in: query.careTypes } });
  }
  if (query.minRate !== undefined || query.maxRate !== undefined) {
    conditions.push({
      hourlyRate: { gte: query.minRate, lte: query.maxRate },
    });
  }
  if (query.experience?.length) {
    conditions.push({
      OR: query.experience.map((band) => ({
        experienceYears: EXPERIENCE_BANDS[band],
      })),
    });
  }
  if (query.verified) conditions.push({ applicationStatus: 'APPROVED' });
  if (query.backgroundChecked) {
    conditions.push({ backgroundCheckedAt: { not: null } });
  }

  return { AND: conditions };
}

const SORT_ORDERS: Record<
  SearchSort,
  Prisma.ProfessionalProfileOrderByWithRelationInput[]
> = {
  recommended: [
    { isFeatured: 'desc' },
    { backgroundCheckedAt: { sort: 'desc', nulls: 'last' } },
    { experienceYears: 'desc' },
  ],
  'price-asc': [{ hourlyRate: 'asc' }],
  'price-desc': [{ hourlyRate: 'desc' }],
  experience: [{ experienceYears: 'desc' }],
};

/** The trailing user id keeps pages stable when sort keys tie. */
export const buildSearchOrder = (sort: SearchSort = 'recommended') => [
  ...SORT_ORDERS[sort],
  { userId: 'asc' as const },
];

export const pageCountFor = (total: number, pageSize: number) =>
  Math.max(1, Math.ceil(total / pageSize));

import type { Prisma } from '../../generated/prisma/client';
import type { ProfessionalRating } from '../../reviews/ratings';
import { displayServiceArea } from './professional-profile.dto';

export class ProfessionalListingDto {
  /** The professional's user id. */
  id: string;
  firstName: string;
  lastName: string;
  category: string;
  careType: string;
  role: string;
  hourlyRate: number;
  experienceYears: number;
  area: string;
  availableDays: number[];
  isVerified: boolean;
  isBackgroundChecked: boolean;
  /** Pays for Premium, which ranks first in the recommended order. */
  isFeatured: boolean;
  headline: string;
  tagline: string;
  about: string;
  likes: string;
  dislikes: string;
  pitch: string;
  isSaved: boolean;
  /** Average stars to one decimal; null until the first review. */
  rating: number | null;
  reviewCount: number;
}

export class ProfessionalSearchResultDto {
  items: ProfessionalListingDto[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

export const listingSelect = (clientId: string) =>
  ({
    userId: true,
    firstName: true,
    lastName: true,
    city: true,
    state: true,
    serviceCategory: true,
    careType: true,
    roleTitle: true,
    hourlyRate: true,
    experienceYears: true,
    availableDays: true,
    serviceArea: true,
    headline: true,
    tagline: true,
    about: true,
    likes: true,
    dislikes: true,
    pitch: true,
    applicationStatus: true,
    backgroundCheckedAt: true,
    isFeatured: true,
    user: {
      select: {
        savedByClients: { where: { clientId }, select: { clientId: true } },
      },
    },
  }) satisfies Prisma.ProfessionalProfileSelect;

export type ProfessionalListingRecord = Prisma.ProfessionalProfileGetPayload<{
  select: ReturnType<typeof listingSelect>;
}>;

/** Only listed profiles reach this mapper, so the required listing fields are filled. */
export function toProfessionalListing(
  profile: ProfessionalListingRecord,
  rating: ProfessionalRating,
): ProfessionalListingDto {
  return {
    id: profile.userId,
    firstName: profile.firstName,
    lastName: profile.lastName,
    category: profile.serviceCategory ?? '',
    careType: profile.careType ?? '',
    role: profile.roleTitle,
    hourlyRate: profile.hourlyRate ?? 0,
    experienceYears: profile.experienceYears ?? 0,
    area: displayServiceArea(profile),
    availableDays: [...profile.availableDays].sort((a, b) => a - b),
    isVerified: profile.applicationStatus === 'APPROVED',
    isBackgroundChecked: profile.backgroundCheckedAt !== null,
    isFeatured: profile.isFeatured,
    headline: profile.headline,
    tagline: profile.tagline,
    about: profile.about,
    likes: profile.likes,
    dislikes: profile.dislikes,
    pitch: profile.pitch,
    isSaved: profile.user.savedByClients.length > 0,
    ...rating,
  };
}

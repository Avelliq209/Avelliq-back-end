import type { Prisma } from '../../generated/prisma/client';
import type { ProfessionalApplicationStatus } from '../../generated/prisma/enums';
import {
  getProfileCompletion,
  type ProfileCompletion,
} from '../profile-completion';

export class ProfessionalProfileDto {
  firstName: string;
  lastName: string;
  serviceCategory: string;
  careType: string | null;
  roleTitle: string;
  hourlyRate: number | null;
  experienceYears: number | null;
  availableDays: number[];
  /** What clients see; falls back to "city, state" until the professional sets one. */
  serviceArea: string;
  headline: string;
  tagline: string;
  about: string;
  likes: string;
  dislikes: string;
  pitch: string;
  applicationStatus: ProfessionalApplicationStatus;
  isVerified: boolean;
  isBackgroundChecked: boolean;
  completion: ProfileCompletion;
}

export const PROFESSIONAL_PROFILE_SELECT = {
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
} satisfies Prisma.ProfessionalProfileSelect;

export type ProfessionalProfileRecord = Prisma.ProfessionalProfileGetPayload<{
  select: typeof PROFESSIONAL_PROFILE_SELECT;
}>;

export const displayServiceArea = (profile: {
  serviceArea: string;
  city: string;
  state: string;
}) => profile.serviceArea || `${profile.city}, ${profile.state}`;

export function toProfessionalProfile(
  profile: ProfessionalProfileRecord,
): ProfessionalProfileDto {
  return {
    firstName: profile.firstName,
    lastName: profile.lastName,
    serviceCategory: profile.serviceCategory,
    careType: profile.careType,
    roleTitle: profile.roleTitle,
    hourlyRate: profile.hourlyRate,
    experienceYears: profile.experienceYears,
    availableDays: [...profile.availableDays].sort((a, b) => a - b),
    serviceArea: displayServiceArea(profile),
    headline: profile.headline,
    tagline: profile.tagline,
    about: profile.about,
    likes: profile.likes,
    dislikes: profile.dislikes,
    pitch: profile.pitch,
    applicationStatus: profile.applicationStatus,
    isVerified: profile.applicationStatus === 'APPROVED',
    isBackgroundChecked: profile.backgroundCheckedAt !== null,
    completion: getProfileCompletion(profile),
  };
}

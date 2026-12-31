import type { Prisma } from '../generated/prisma/client';
import type { ProfessionalApplicationStatus } from '../generated/prisma/enums';

/** The listing fields a professional fills in from their dashboard. */
export interface ListingFields {
  careType: string | null;
  roleTitle: string;
  hourlyRate: number | null;
  experienceYears: number | null;
  availableDays: number[];
  headline: string;
  about: string;
  tagline: string;
  likes: string;
  dislikes: string;
  pitch: string;
}

type ListingField = keyof ListingFields;

/** Labels double as the "next step" prompt, in the order a professional is asked to fill them. */
export const LISTING_REQUIRED_FIELDS: { field: ListingField; label: string }[] =
  [
    { field: 'careType', label: 'Choose the type of care you offer' },
    { field: 'roleTitle', label: 'Add your role title' },
    { field: 'hourlyRate', label: 'Set your hourly rate' },
    { field: 'experienceYears', label: 'Add your years of experience' },
    { field: 'availableDays', label: 'Pick the days you are available' },
    { field: 'headline', label: 'Write a headline' },
    { field: 'about', label: 'Tell families about yourself' },
  ];

const LISTING_OPTIONAL_FIELDS: { field: ListingField; label: string }[] = [
  { field: 'tagline', label: 'Add a tagline' },
  { field: 'likes', label: 'Share what you enjoy about your work' },
  { field: 'dislikes', label: 'Share what you would rather avoid' },
  { field: 'pitch', label: 'Tell families why they should book you' },
];

const isFilled = (value: ListingFields[ListingField]) => {
  if (value === null) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return true;
};

export interface ProfileCompletion {
  /** Share of all listing fields filled, 0 to 100. */
  percent: number;
  /** True once every required field is filled; the profile then only needs an admin's approval. */
  hasRequiredFields: boolean;
  /** The profile appears in Find Care: it is approved and every required field is filled. */
  isListed: boolean;
  /** The first field still to fill, required ones first; null when everything is done. */
  nextStep: string | null;
}

export function getProfileCompletion(
  profile: ListingFields & {
    applicationStatus: ProfessionalApplicationStatus;
  },
): ProfileCompletion {
  const all = [...LISTING_REQUIRED_FIELDS, ...LISTING_OPTIONAL_FIELDS];
  const missing = all.filter(({ field }) => !isFilled(profile[field]));
  const hasRequiredFields = LISTING_REQUIRED_FIELDS.every(({ field }) =>
    isFilled(profile[field]),
  );

  return {
    percent: Math.round(((all.length - missing.length) / all.length) * 100),
    hasRequiredFields,
    isListed: hasRequiredFields && profile.applicationStatus === 'APPROVED',
    nextStep: missing[0]?.label ?? null,
  };
}

/**
 * The same rule as getProfileCompletion's isListed, as a query filter for Find Care.
 * Text fields are trimmed on save, so a non-empty value is a filled one.
 * It also leaves out suspended accounts, which cannot sign in to see their own completion.
 */
export const LISTED_PROFILE_WHERE = {
  applicationStatus: 'APPROVED',
  serviceCategory: { not: null },
  careType: { not: null },
  roleTitle: { not: '' },
  hourlyRate: { not: null },
  experienceYears: { not: null },
  availableDays: { isEmpty: false },
  headline: { not: '' },
  about: { not: '' },
  user: { suspendedAt: null },
} satisfies Prisma.ProfessionalProfileWhereInput;

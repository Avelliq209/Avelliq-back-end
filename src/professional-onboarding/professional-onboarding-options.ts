import type { ServiceCategory } from '../auth/professional-options';

// Mirrors the options in avelliq-client (features/professional-onboarding/data). Change both together.
export const PROFESSIONAL_SERVICES = [
  'childcare',
  'senior-support',
  'housekeeping-organization',
  'household-management',
  'personal-assistance-concierge',
  'education-tutoring',
  'pet-care',
  'travel-support',
  'event-support',
] as const;

export type ProfessionalService = (typeof PROFESSIONAL_SERVICES)[number];

/** The Find Care category a service lists under; services without one cannot be listed yet. */
export const SERVICE_LISTING_CATEGORY: Record<
  ProfessionalService,
  ServiceCategory | null
> = {
  childcare: 'childcare',
  'senior-support': 'senior-care',
  'housekeeping-organization': 'housekeeping',
  'household-management': 'house-sitters',
  'personal-assistance-concierge': 'concierge',
  'education-tutoring': null,
  'pet-care': 'pet-care',
  'travel-support': null,
  'event-support': null,
};

export const listingCategoryFor = (services: readonly string[]) =>
  PROFESSIONAL_SERVICES.filter((service) => services.includes(service))
    .map((service) => SERVICE_LISTING_CATEGORY[service])
    .find((category) => category !== null) ?? null;

export const YES_NO = ['yes', 'no'] as const;
export const YES_NO_CONDITIONAL = ['yes', 'no', 'conditional'] as const;
export const YES_NO_NOT_APPLICABLE = ['yes', 'no', 'not-applicable'] as const;

export const EXPERIENCE_LEVELS = [
  'emerging',
  'developing',
  'experienced',
  'advanced',
  'established',
] as const;

export const CLIENT_TYPES = [
  'families-young-children',
  'seniors',
  'special-needs',
  'busy-professionals',
  'high-profile-households',
  'businesses',
  'pet-owners',
] as const;

export const WORKING_STYLES = [
  'structured',
  'flexible',
  'proactive',
  'collaborative',
  'independent',
] as const;

export const FEEDBACK_PREFERENCES = [
  'written',
  'verbal',
  'scheduled-discussions',
] as const;

export const COMMUNICATION_STYLES = [
  'direct',
  'diplomatic',
  'detailed',
  'concise',
  'adaptable',
] as const;

export const ADVANCE_NOTICE = [
  'same-day',
  '24-hours',
  '48-hours',
  'one-week',
  'two-weeks',
] as const;

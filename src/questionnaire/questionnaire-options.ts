// Mirrors the options in avelliq-client (features/questionnaire/data/questions.ts). Change both together.
export const SUPPORT_RECIPIENTS = [
  'myself',
  'family',
  'children',
  'parents-or-relatives',
  'household',
  'someone-else',
] as const;

export const SUPPORT_AREAS = [
  'childcare',
  'senior-support',
  'home-care-organization',
  'household-management',
  'personal-assistance',
  'education-tutoring',
  'pet-care',
  'travel-support',
] as const;

export const SUPPORT_FREQUENCIES = [
  'occasional',
  'weekly',
  'daily',
  'full-time',
  'seasonal',
  'as-needed',
  'exploring',
] as const;

export const INVOLVEMENT_LEVELS = [
  'self-managed',
  'recommendations',
  'sourcing-interviews',
  'coordinated-requests',
  'fully-managed',
] as const;

export const PRIORITIES = [
  'trust-safety',
  'professional-experience',
  'consistency',
  'flexibility',
  'affordability',
  'convenience',
  'privacy-discretion',
  'specialized-qualifications',
] as const;

export const LIFE_SEASONS = [
  'new-baby',
  'raising-family',
  'busy-career',
  'new-home',
  'aging-relatives',
  'celebration',
  'traveling',
  'everyday-life',
] as const;

export const START_TIMELINES = [
  'as-soon-as-possible',
  'next-week',
  'next-month',
  'next-three-months',
  'exploring',
] as const;

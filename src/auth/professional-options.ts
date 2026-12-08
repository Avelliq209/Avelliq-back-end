// Mirrors the option lists in avelliq-client (features/auth/data/options.ts and
// features/services/data/services.ts). Change both together.
export const SERVICE_CATEGORIES = [
  'childcare',
  'housekeeping',
  'house-sitters',
  'senior-care',
  'concierge',
  'pet-care',
] as const;

export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];

/** Mirrors each service's offerings in avelliq-client features/services/data/services.ts. */
export const CARE_TYPES: Record<ServiceCategory, readonly string[]> = {
  childcare: [
    'Nannies',
    'Babysitters',
    'Live-in caregivers',
    'Travel & event nannies',
    'Doulas',
    'Special needs childcare',
  ],
  housekeeping: [
    'General housekeeping',
    'Deep cleaning',
    'Move-in & move-out',
    'Laundry & ironing',
  ],
  'house-sitters': ['House supervision', 'Property check-ins', 'Home routines'],
  'senior-care': [
    'Certified Nursing Assistants',
    'Elder caregivers',
    'Companion caregivers',
    'Special needs caregivers',
  ],
  concierge: ['Personal concierge', 'Lifestyle assistant', 'Errand services'],
  'pet-care': ['Pet sitters', 'Pet walkers', 'At-home check-ins'],
};

export const isServiceCategory = (value: string): value is ServiceCategory =>
  (SERVICE_CATEGORIES as readonly string[]).includes(value);

/** Mirrors CARE_CATEGORIES in avelliq-client features/professionals/data/categories.ts. */
const CATEGORY_LABELS: Record<ServiceCategory, string> = {
  childcare: 'Childcare',
  housekeeping: 'Housekeeping',
  'house-sitters': 'House Sitting',
  'senior-care': 'Senior Care',
  concierge: 'Concierge',
  'pet-care': 'Pet Care',
};

export const getCategoryLabelFor = (category: string) =>
  isServiceCategory(category) ? CATEGORY_LABELS[category] : 'Care';

export const YEARS_OF_EXPERIENCE = ['under-1', '1-2', '3-5', '5-plus'] as const;

export const AVAILABILITY = [
  'full-time',
  'part-time',
  'weekends',
  'flexible',
] as const;

export const US_STATE_CODES = [
  'AL',
  'AK',
  'AZ',
  'AR',
  'CA',
  'CO',
  'CT',
  'DE',
  'DC',
  'FL',
  'GA',
  'HI',
  'ID',
  'IL',
  'IN',
  'IA',
  'KS',
  'KY',
  'LA',
  'ME',
  'MD',
  'MA',
  'MI',
  'MN',
  'MS',
  'MO',
  'MT',
  'NE',
  'NV',
  'NH',
  'NJ',
  'NM',
  'NY',
  'NC',
  'ND',
  'OH',
  'OK',
  'OR',
  'PA',
  'RI',
  'SC',
  'SD',
  'TN',
  'TX',
  'UT',
  'VT',
  'VA',
  'WA',
  'WV',
  'WI',
  'WY',
] as const;

export const MINIMUM_PROFESSIONAL_AGE = 18;

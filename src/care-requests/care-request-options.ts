/** Mirror the care request form's options in avelliq-client features/care-request/data/options.ts. */
export const HOURS_PER_SESSION = ['1-3', '4-6', '7-9', '10-plus'] as const;
export const NUMBER_OF_CHILDREN = ['none', '1', '2', '3', '4-plus'] as const;
export const TIMES_OF_DAY = [
  'mornings',
  'afternoons',
  'evenings',
  'weekends',
  'overnight',
] as const;

/** A client can have this many open requests at once, so the board is not flooded. */
export const MAX_OPEN_REQUESTS = 10;
export const MAX_DAYS_AHEAD = 365;
export const CARE_REQUEST_PAGE_SIZE = 20;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Start dates are calendar dates without a zone, so a request stays open until its start date has
 * passed everywhere: from the day before today in UTC.
 */
export function openStartDateCutoff(now: Date): Date {
  const yesterday = new Date(now.getTime() - DAY_MS);
  return new Date(
    Date.UTC(
      yesterday.getUTCFullYear(),
      yesterday.getUTCMonth(),
      yesterday.getUTCDate(),
    ),
  );
}

export const OPEN_CARE_REQUEST_WHERE = (now: Date) =>
  ({
    status: 'OPEN',
    startDate: { gte: openStartDateCutoff(now) },
  }) as const;

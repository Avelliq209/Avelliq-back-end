import { BadRequestException } from '@nestjs/common';
import { randomInt } from 'node:crypto';

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export const SLOT_MINUTES = 30;
export const MIN_DURATION_HOURS = 1;
export const MAX_DURATION_HOURS = 16;
export const MAX_DAYS_AHEAD = 90;
/** Cancelling at least this long before the start returns the whole payment; later returns nothing. */
export const FREE_CANCELLATION_HOURS = 24;
/** Whole US dollars, mirrored by SERVICE_FEE in the client's bookings pricing. */
export const SERVICE_FEE_DOLLARS = 10;

const CENTS_PER_DOLLAR = 100;
const REFERENCE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const REFERENCE_SUFFIX_LENGTH = 4;

export interface BookingPrice {
  hours: number;
  careAmountCents: number;
  serviceFeeCents: number;
  totalCents: number;
}

/** Weekday in the given zone, as Date.getDay() numbers it (0 is Sunday). */
export function weekdayIn(date: Date, timeZone: string): number {
  const weekday = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone,
  }).format(date);
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(weekday);
}

/** Calendar date in the given zone as YYMMDD. */
function compactDateIn(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
    timeZone,
  }).formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${part('year')}${part('month')}${part('day')}`;
}

export function createBookingReference(startsAt: Date, timeZone: string) {
  const suffix = Array.from(
    { length: REFERENCE_SUFFIX_LENGTH },
    () => REFERENCE_ALPHABET[randomInt(REFERENCE_ALPHABET.length)],
  ).join('');
  return `AV-${compactDateIn(startsAt, timeZone)}-${suffix}`;
}

export const getRefundDeadline = (startsAt: Date) =>
  new Date(startsAt.getTime() - FREE_CANCELLATION_HOURS * HOUR_MS);

interface ScheduleCheck {
  startsAt: Date;
  endsAt: Date;
  timeZone: string;
  availableDays: number[];
  now: Date;
}

export function assertBookableSchedule({
  startsAt,
  endsAt,
  timeZone,
  availableDays,
  now,
}: ScheduleCheck): void {
  const durationMs = endsAt.getTime() - startsAt.getTime();
  const problems: [boolean, string][] = [
    [startsAt <= now, 'Choose a start time in the future.'],
    [
      startsAt.getTime() - now.getTime() > MAX_DAYS_AHEAD * DAY_MS,
      `Bookings can be made up to ${MAX_DAYS_AHEAD} days ahead.`,
    ],
    [
      startsAt.getTime() % (SLOT_MINUTES * MINUTE_MS) !== 0 ||
        durationMs % (SLOT_MINUTES * MINUTE_MS) !== 0,
      `Times must fall on ${SLOT_MINUTES}-minute slots.`,
    ],
    [
      durationMs < MIN_DURATION_HOURS * HOUR_MS ||
        durationMs > MAX_DURATION_HOURS * HOUR_MS,
      `Bookings last from ${MIN_DURATION_HOURS} to ${MAX_DURATION_HOURS} hours.`,
    ],
    [
      !availableDays.includes(weekdayIn(startsAt, timeZone)),
      'This professional is not available on that day.',
    ],
  ];

  const problem = problems.find(([failed]) => failed);
  if (problem) throw new BadRequestException(problem[1]);
}

/** Bounds every range query so one request never scans a user's whole history. */
export function assertTimeRange(from: Date, to: Date, maxDays: number): void {
  const range = to.getTime() - from.getTime();
  if (range <= 0) {
    throw new BadRequestException('"to" must be after "from".');
  }
  if (range > maxDays * DAY_MS) {
    throw new BadRequestException(
      `The range can span at most ${maxDays} days.`,
    );
  }
}

export function priceBooking(
  startsAt: Date,
  endsAt: Date,
  hourlyRateDollars: number,
): BookingPrice {
  const hours = (endsAt.getTime() - startsAt.getTime()) / HOUR_MS;
  const careAmountCents = Math.round(
    hours * hourlyRateDollars * CENTS_PER_DOLLAR,
  );
  const serviceFeeCents = SERVICE_FEE_DOLLARS * CENTS_PER_DOLLAR;
  return {
    hours,
    careAmountCents,
    serviceFeeCents,
    totalCents: careAmountCents + serviceFeeCents,
  };
}

const BRAND_LABELS: Record<string, string> = {
  amex: 'American Express',
  diners: 'Diners Club',
  discover: 'Discover',
  jcb: 'JCB',
  mastercard: 'Mastercard',
  unionpay: 'UnionPay',
  visa: 'Visa',
};

export const describeCard = (card: { brand: string; last4: string } | null) =>
  card
    ? `${BRAND_LABELS[card.brand] ?? 'Card'} ending in ${card.last4}`
    : 'Card';

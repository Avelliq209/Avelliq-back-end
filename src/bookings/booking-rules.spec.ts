import { BadRequestException } from '@nestjs/common';

import {
  assertBookableSchedule,
  createBookingReference,
  describeCard,
  priceBooking,
  weekdayIn,
} from './booking-rules';

const NOW = new Date('2026-12-07T12:00:00.000Z');
// Tuesday 8 December 2026, 3pm to 7pm in New York.
const STARTS_AT = new Date('2026-12-08T20:00:00.000Z');
const ENDS_AT = new Date('2026-12-09T00:00:00.000Z');
const TIME_ZONE = 'America/New_York';

const schedule = (overrides: object = {}) => ({
  startsAt: STARTS_AT,
  endsAt: ENDS_AT,
  timeZone: TIME_ZONE,
  availableDays: [2],
  now: NOW,
  ...overrides,
});

describe('weekdayIn', () => {
  it('uses the booking time zone, not UTC', () => {
    expect(weekdayIn(ENDS_AT, 'UTC')).toBe(3);
    expect(weekdayIn(ENDS_AT, TIME_ZONE)).toBe(2);
  });
});

describe('assertBookableSchedule', () => {
  it('accepts a future booking on an available day', () => {
    expect(() => assertBookableSchedule(schedule())).not.toThrow();
  });

  it.each([
    ['in the past', { now: new Date('2026-12-09T00:00:00.000Z') }],
    ['too far ahead', { now: new Date('2026-08-01T00:00:00.000Z') }],
    ['off the half hour', { startsAt: new Date('2026-12-08T20:15:00.000Z') }],
    ['shorter than an hour', { endsAt: new Date('2026-12-08T20:30:00.000Z') }],
    ['longer than 16 hours', { endsAt: new Date('2026-12-09T12:30:00.000Z') }],
    ['on an unavailable day', { availableDays: [1, 3] }],
  ])('rejects a booking %s', (_case, overrides) => {
    expect(() => assertBookableSchedule(schedule(overrides))).toThrow(
      BadRequestException,
    );
  });
});

describe('priceBooking', () => {
  it('charges the hourly rate for the duration plus the $10 service fee', () => {
    expect(
      priceBooking(STARTS_AT, new Date('2026-12-08T22:30:00.000Z'), 25),
    ).toEqual({
      hours: 2.5,
      careAmountCents: 6250,
      serviceFeeCents: 1000,
      totalCents: 7250,
    });
  });
});

describe('createBookingReference', () => {
  it('uses the local start date and a random suffix', () => {
    expect(createBookingReference(ENDS_AT, TIME_ZONE)).toMatch(
      /^AV-261208-[2-9A-HJ-NP-Z]{4}$/,
    );
  });
});

describe('describeCard', () => {
  it('names the card brand and last four digits', () => {
    expect(describeCard({ brand: 'visa', last4: '4242' })).toBe(
      'Visa ending in 4242',
    );
    expect(describeCard({ brand: 'eftpos_au', last4: '0001' })).toBe(
      'Card ending in 0001',
    );
  });
});

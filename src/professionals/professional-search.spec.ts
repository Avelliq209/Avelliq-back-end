import 'reflect-metadata';

import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { SearchProfessionalsQueryDto } from './dto/search-professionals-query.dto';
import {
  buildSearchOrder,
  buildSearchWhere,
  pageCountFor,
} from './professional-search';
import { LISTED_PROFILE_WHERE } from './profile-completion';

const parse = (query: object) => {
  const dto = plainToInstance(SearchProfessionalsQueryDto, query);
  return { dto, errors: validateSync(dto, { whitelist: true }) };
};

describe('SearchProfessionalsQueryDto', () => {
  it('parses comma-separated lists, numbers and booleans from the query string', () => {
    const { dto, errors } = parse({
      category: 'childcare',
      careTypes: 'Nannies, Babysitters',
      experience: '1-3,5+',
      day: '2',
      minRate: '15',
      verified: 'true',
      backgroundChecked: 'false',
    });

    expect(errors).toHaveLength(0);
    expect(dto).toMatchObject({
      careTypes: ['Nannies', 'Babysitters'],
      experience: ['1-3', '5+'],
      day: 2,
      minRate: 15,
      verified: true,
      backgroundChecked: false,
    });
  });

  it.each([
    { category: 'plumbing' },
    { category: 'childcare', day: '7' },
    { category: 'childcare', experience: '10+' },
    { category: 'childcare', sort: 'rating' },
    { category: 'childcare', verified: 'yes' },
    { category: 'childcare', pageSize: '100' },
  ])('rejects %o', (query) => {
    expect(parse(query).errors.length).toBeGreaterThan(0);
  });
});

describe('buildSearchWhere', () => {
  it('only searches listed profiles in the category', () => {
    expect(buildSearchWhere(parse({ category: 'pet-care' }).dto)).toEqual({
      AND: [LISTED_PROFILE_WHERE, { serviceCategory: 'pet-care' }],
    });
  });

  it('never lists a professional who is not approved or is suspended', () => {
    expect(LISTED_PROFILE_WHERE).toMatchObject({
      applicationStatus: 'APPROVED',
      user: { suspendedAt: null },
    });
  });

  it('requires every query word to match a name, role or care type', () => {
    const { AND } = buildSearchWhere(
      parse({ category: 'childcare', q: '  grace  nanny ' }).dto,
    ) as { AND: unknown[] };

    expect(AND.slice(2)).toEqual(
      ['grace', 'nanny'].map((word) => ({
        OR: ['firstName', 'lastName', 'roleTitle', 'careType'].map((field) => ({
          [field]: { contains: word, mode: 'insensitive' },
        })),
      })),
    );
  });

  it('matches an area against the service area or the "city, state" fallback', () => {
    const { AND } = buildSearchWhere(
      parse({ category: 'childcare', area: 'Brooklyn, NY' }).dto,
    ) as { AND: unknown[] };

    expect(AND[2]).toEqual({
      OR: [
        { serviceArea: 'Brooklyn, NY' },
        { serviceArea: '', city: 'Brooklyn', state: 'NY' },
      ],
    });
  });

  it('maps filters to profile conditions', () => {
    const { AND } = buildSearchWhere(
      parse({
        category: 'childcare',
        day: '0',
        careTypes: 'Nannies',
        minRate: '20',
        maxRate: '40',
        experience: '1-3,5+',
        verified: 'true',
        backgroundChecked: 'true',
      }).dto,
    ) as { AND: unknown[] };

    expect(AND.slice(2)).toEqual([
      { availableDays: { has: 0 } },
      { careType: { in: ['Nannies'] } },
      { hourlyRate: { gte: 20, lte: 40 } },
      {
        OR: [
          { experienceYears: { gte: 1, lte: 3 } },
          { experienceYears: { gte: 5 } },
        ],
      },
      { applicationStatus: 'APPROVED' },
      { backgroundCheckedAt: { not: null } },
    ]);
  });
});

describe('buildSearchOrder', () => {
  it('breaks ties by user id so pages stay stable', () => {
    expect(buildSearchOrder('price-asc')).toEqual([
      { hourlyRate: 'asc' },
      { userId: 'asc' },
    ]);
    expect(buildSearchOrder().at(-1)).toEqual({ userId: 'asc' });
  });
});

describe('pageCountFor', () => {
  it('always has at least one page', () => {
    expect(pageCountFor(0, 6)).toBe(1);
    expect(pageCountFor(7, 6)).toBe(2);
  });
});

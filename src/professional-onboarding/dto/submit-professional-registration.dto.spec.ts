import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate, validateSync } from 'class-validator';

import { isCityInState } from '../../auth/dto/validators';
import { SubmitProfessionalRegistrationDto } from './submit-professional-registration.dto';

const VALID = {
  legalName: 'Jane Amelia Doe',
  phoneNumber: '(555) 123-4567',
  city: 'San Francisco',
  state: 'CA',
  zipCode: '94102',
  isAdult: true,
  services: ['childcare', 'event-support'],
  hasQualifications: false,
  screeningConsent: true,
  informationConfirmed: true,
  privacyAcknowledged: true,
};

const errorsFor = (overrides: Record<string, unknown> = {}) =>
  Object.fromEntries(
    validateSync(
      plainToInstance(SubmitProfessionalRegistrationDto, {
        ...VALID,
        ...overrides,
      }),
    ).map(({ property, constraints }) => [property, constraints]),
  );

async function cityErrors(city: unknown, state: unknown) {
  const dto = plainToInstance(SubmitProfessionalRegistrationDto, {
    city,
    state,
  });
  const errors = await validate(dto);
  return errors.find((error) => error.property === 'city')?.constraints ?? {};
}

describe('SubmitProfessionalRegistrationDto', () => {
  it('accepts a complete registration', () => {
    expect(errorsFor()).toEqual({});
  });

  it.each([
    ['an applicant under 18', { isAdult: false }, 'isAdult'],
    ['no screening consent', { screeningConsent: false }, 'screeningConsent'],
    [
      'unconfirmed answers',
      { informationConfirmed: false },
      'informationConfirmed',
    ],
    [
      'no privacy acknowledgment',
      { privacyAcknowledged: undefined },
      'privacyAcknowledged',
    ],
    ['no services', { services: [] }, 'services'],
    ['an unknown service', { services: ['plumbing'] }, 'services'],
    [
      'a missing qualifications answer',
      { hasQualifications: 'yes' },
      'hasQualifications',
    ],
    ['a malformed ZIP code', { zipCode: '941' }, 'zipCode'],
  ])('rejects %s', (_label, overrides, field) => {
    expect(Object.keys(errorsFor(overrides))).toEqual([field]);
  });
});

describe('isCityInState', () => {
  it('accepts a city that belongs to the state', () => {
    expect(isCityInState('San Francisco', 'CA')).toBe(true);
    expect(isCityInState('Anchorage', 'AK')).toBe(true);
  });

  it('rejects a city from a different state', () => {
    expect(isCityInState('San Francisco', 'AK')).toBe(false);
  });

  it('rejects an unknown state', () => {
    expect(isCityInState('San Francisco', 'ZZ')).toBe(false);
    expect(isCityInState('San Francisco', 'constructor')).toBe(false);
  });
});

describe('SubmitProfessionalRegistrationDto city', () => {
  it('passes when the city is in the selected state', async () => {
    expect(await cityErrors('San Francisco', 'CA')).not.toHaveProperty(
      'isCityInState',
    );
  });

  it('fails when the city is not in the selected state', async () => {
    expect(await cityErrors('San Francisco', 'AK')).toHaveProperty(
      'isCityInState',
      'Select a city in your state.',
    );
  });

  it('accepts surrounding whitespace because the field is trimmed first', async () => {
    expect(await cityErrors('  Anchorage  ', 'AK')).not.toHaveProperty(
      'isCityInState',
    );
  });

  it('fails when the state is missing', async () => {
    expect(await cityErrors('Anchorage', undefined)).toHaveProperty(
      'isCityInState',
    );
  });
});

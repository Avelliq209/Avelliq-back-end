import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { RegisterProfessionalDto } from './register-professional.dto';
import { isCityInState } from './validators';

async function cityErrors(city: unknown, state: unknown) {
  const dto = plainToInstance(RegisterProfessionalDto, { city, state });
  const errors = await validate(dto);
  return errors.find((error) => error.property === 'city')?.constraints ?? {};
}

describe('isCityInState', () => {
  it('accepts a city that belongs to the state', () => {
    expect(isCityInState('San Francisco', 'CA')).toBe(true);
    expect(isCityInState('Anchorage', 'AK')).toBe(true);
  });

  it('rejects a city from a different state', () => {
    expect(isCityInState('San Francisco', 'AK')).toBe(false);
  });

  it('rejects unknown states and inherited object keys', () => {
    expect(isCityInState('San Francisco', 'ZZ')).toBe(false);
    expect(isCityInState('San Francisco', 'constructor')).toBe(false);
  });
});

describe('RegisterProfessionalDto city', () => {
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

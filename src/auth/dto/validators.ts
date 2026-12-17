import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';

import { normalizeEmail, trimString } from '../../common/validation/transforms';
import { US_CITIES_BY_STATE } from '../data/us-cities';

const PASSWORD_MIN_LENGTH = 8;
// argon2 accepts long inputs, but an upper bound stops oversized payloads from burning CPU.
const PASSWORD_MAX_LENGTH = 128;
const ZIP_CODE_PATTERN = /^\d{5}(-\d{4})?$/;
const PHONE_PATTERN = /^\+?[\d\s().-]{7,20}$/;

export const EmailField = () =>
  applyDecorators(
    Transform(normalizeEmail),
    IsEmail({}, { message: 'Enter a valid email address.' }),
    MaxLength(254),
  );

export const NewPasswordField = () =>
  applyDecorators(
    IsString(),
    MinLength(PASSWORD_MIN_LENGTH, {
      message: `Use at least ${PASSWORD_MIN_LENGTH} characters.`,
    }),
    MaxLength(PASSWORD_MAX_LENGTH),
    Matches(/[A-Za-z]/, { message: 'Include at least one letter.' }),
    Matches(/\d/, { message: 'Include at least one number.' }),
  );

export const TextField = (maxLength: number, minLength = 1) =>
  applyDecorators(
    Transform(trimString),
    IsString(),
    MinLength(minLength),
    MaxLength(maxLength),
  );

export const PhoneField = () =>
  applyDecorators(
    Transform(trimString),
    IsString(),
    Matches(PHONE_PATTERN, { message: 'Enter a valid phone number.' }),
  );

export const ZipCodeField = () =>
  applyDecorators(
    Transform(trimString),
    Matches(ZIP_CODE_PATTERN, { message: 'Enter a valid zip code.' }),
  );

export function IsBirthDateAtLeastAge(
  minimumAge: number,
  options?: ValidationOptions,
) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'isBirthDateAtLeastAge',
      target: target.constructor,
      propertyName,
      options: {
        message: `You must be at least ${minimumAge} years old.`,
        ...options,
      },
      validator: {
        validate: (value: unknown) => {
          if (typeof value !== 'string') return false;
          const birthDate = new Date(`${value}T00:00:00Z`);
          if (Number.isNaN(birthDate.getTime())) return false;

          const cutoff = new Date();
          cutoff.setUTCFullYear(cutoff.getUTCFullYear() - minimumAge);
          return birthDate <= cutoff;
        },
      },
    });
}

const citySetsByState = new Map<string, ReadonlySet<string>>();

export function isCityInState(city: string, state: string): boolean {
  if (!Object.hasOwn(US_CITIES_BY_STATE, state)) return false;
  let cities = citySetsByState.get(state);
  if (!cities) {
    cities = new Set(US_CITIES_BY_STATE[state]);
    citySetsByState.set(state, cities);
  }
  return cities.has(city);
}

export function IsCityInState(
  stateProperty: string,
  options?: ValidationOptions,
) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'isCityInState',
      target: target.constructor,
      propertyName,
      constraints: [stateProperty],
      options: { message: 'Select a city in your state.', ...options },
      validator: {
        validate: (value: unknown, args: ValidationArguments) => {
          const state = (args.object as Record<string, unknown>)[stateProperty];
          return (
            typeof value === 'string' &&
            typeof state === 'string' &&
            isCityInState(value, state)
          );
        },
      },
    });
}

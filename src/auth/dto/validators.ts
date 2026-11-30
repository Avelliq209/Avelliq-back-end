import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  registerDecorator,
  type ValidationOptions,
} from 'class-validator';

import { normalizeEmail, trimString } from '../../common/validation/transforms';

const PASSWORD_MIN_LENGTH = 8;
// argon2 accepts long inputs, but an upper bound stops oversized payloads from burning CPU.
const PASSWORD_MAX_LENGTH = 128;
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

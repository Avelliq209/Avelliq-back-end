import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

import { SERVICE_CATEGORIES } from '../../auth/professional-options';
import { trimString } from '../../common/validation/transforms';

const MIN_HOURLY_RATE = 5;
const MAX_HOURLY_RATE = 500;
const MAX_EXPERIENCE_YEARS = 60;

/** Skips validation only when the field is left out; unlike IsOptional, null is still rejected. */
const IfPresent = () => ValidateIf((_, value) => value !== undefined);

/** Optional, trimmed text that may be cleared with an empty string, but not set to null. */
const OptionalText = (maxLength: number) => (target: object, key: string) => {
  IfPresent()(target, key);
  Transform(trimString)(target, key);
  IsString()(target, key);
  MaxLength(maxLength)(target, key);
};

/** Every field is optional: the dashboard saves the profile in sections. Null clears a number. */
export class UpdateProfessionalProfileDto {
  @IfPresent()
  @IsIn(SERVICE_CATEGORIES, { message: 'Select a service category.' })
  serviceCategory?: string;

  /** Checked against the category's care types in the service, after the update is merged. */
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Transform(trimString)
  @IsString()
  @MaxLength(60)
  careType?: string | null;

  @OptionalText(60)
  roleTitle?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt({ message: 'Enter a whole dollar amount.' })
  @Min(MIN_HOURLY_RATE, {
    message: `Rates start at $${MIN_HOURLY_RATE} an hour.`,
  })
  @Max(MAX_HOURLY_RATE, {
    message: `Rates can be at most $${MAX_HOURLY_RATE} an hour.`,
  })
  hourlyRate?: number | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt({ message: 'Enter a whole number of years.' })
  @Min(0)
  @Max(MAX_EXPERIENCE_YEARS)
  experienceYears?: number | null;

  @IfPresent()
  @IsArray()
  @ArrayMaxSize(7)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  availableDays?: number[];

  @OptionalText(100)
  serviceArea?: string;

  @OptionalText(120)
  headline?: string;

  @OptionalText(160)
  tagline?: string;

  @OptionalText(1500)
  about?: string;

  @OptionalText(500)
  likes?: string;

  @OptionalText(500)
  dislikes?: string;

  @OptionalText(1000)
  pitch?: string;
}

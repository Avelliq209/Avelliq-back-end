import { Transform } from 'class-transformer';
import {
  Equals,
  IsDateString,
  IsIn,
  IsJWT,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

import { trimString } from '../../common/validation/transforms';
import {
  AVAILABILITY,
  MINIMUM_PROFESSIONAL_AGE,
  SERVICE_CATEGORIES,
  US_STATE_CODES,
  YEARS_OF_EXPERIENCE,
} from '../professional-options';
import {
  IsBirthDateAtLeastAge,
  NewPasswordField,
  PhoneField,
  TextField,
} from './validators';

export class RegisterProfessionalDto {
  @IsJWT({ message: 'Verify your email before creating an account.' })
  emailVerificationToken: string;

  @NewPasswordField()
  password: string;

  @Equals(true, {
    message:
      'Please accept the terms and consent to a background check to continue.',
  })
  acceptedTermsAndBackgroundCheck: boolean;

  @TextField(100)
  firstName: string;

  @TextField(100)
  lastName: string;

  @PhoneField()
  phoneNumber: string;

  @IsDateString({ strict: true }, { message: 'Enter a valid date of birth.' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Use the YYYY-MM-DD format.' })
  @IsBirthDateAtLeastAge(MINIMUM_PROFESSIONAL_AGE)
  dateOfBirth: string;

  @TextField(100)
  city: string;

  @IsIn(US_STATE_CODES, { message: 'Select your state.' })
  state: string;

  @TextField(200)
  homeAddress: string;

  @Matches(/^\d{5}(-\d{4})?$/, { message: 'Enter a valid zip code.' })
  zipCode: string;

  @IsIn(SERVICE_CATEGORIES, { message: 'Select a service category.' })
  serviceCategory: string;

  @IsIn(YEARS_OF_EXPERIENCE, { message: 'Select your experience.' })
  yearsOfExperience: string;

  @IsIn(AVAILABILITY, { message: 'Select your availability.' })
  availability: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(300)
  certifications = '';

  @Matches(/^\d{4}$/, { message: 'Enter exactly 4 digits.' })
  ssnLastFour: string;
}

import { Equals, IsBoolean, IsIn } from 'class-validator';

import { US_STATE_CODES } from '../../auth/professional-options';
import {
  ChoicesField,
  IsCityInState,
  PhoneField,
  TextField,
  ZipCodeField,
} from '../../auth/dto/validators';
import { PROFESSIONAL_SERVICES } from '../professional-onboarding-options';

export class SubmitProfessionalRegistrationDto {
  @TextField(150, 2)
  legalName: string;

  @PhoneField()
  phoneNumber: string;

  @TextField(100)
  @IsCityInState('state')
  city: string;

  @IsIn(US_STATE_CODES, { message: 'Select your state.' })
  state: string;

  @ZipCodeField()
  zipCode: string;

  @Equals(true, { message: 'You must be 18 or older to join Avelliq.' })
  isAdult: boolean;

  @ChoicesField(PROFESSIONAL_SERVICES, 'Select at least one service.')
  services: string[];

  @IsBoolean({ message: 'Tell us whether you hold any qualifications.' })
  hasQualifications: boolean;

  @Equals(true, {
    message:
      'Identity verification and background screening are required to join Avelliq.',
  })
  screeningConsent: boolean;

  @Equals(true, { message: 'Confirm that your information is accurate.' })
  informationConfirmed: boolean;

  @Equals(true, { message: 'Acknowledge the Privacy Policy to continue.' })
  privacyAcknowledged: boolean;
}

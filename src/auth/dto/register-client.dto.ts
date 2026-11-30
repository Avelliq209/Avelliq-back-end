import { Equals } from 'class-validator';

import {
  EmailField,
  NewPasswordField,
  PhoneField,
  TextField,
} from './validators';

export class RegisterClientDto {
  @TextField(100, 2)
  fullName: string;

  @EmailField()
  email: string;

  @PhoneField()
  phoneNumber: string;

  @TextField(100)
  city: string;

  @TextField(200)
  homeAddress: string;

  @NewPasswordField()
  password: string;

  @Equals(true, {
    message: 'Please accept the Terms of Service and Privacy Policy.',
  })
  acceptedTerms: boolean;
}

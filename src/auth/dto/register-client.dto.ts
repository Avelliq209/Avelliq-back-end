import { Equals } from 'class-validator';

import { EmailField, NewPasswordField, TextField } from './validators';

export class RegisterClientDto {
  @TextField(100, 2)
  fullName: string;

  @EmailField()
  email: string;

  @NewPasswordField()
  password: string;

  @Equals(true, {
    message: 'Please accept the Terms of Service and Privacy Policy.',
  })
  acceptedTerms: boolean;
}

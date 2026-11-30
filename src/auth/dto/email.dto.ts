import { IsString, Matches } from 'class-validator';

import { EMAIL_VERIFICATION_CODE_DIGITS } from '../auth.constants';
import { EmailField } from './validators';

export class EmailDto {
  @EmailField()
  email: string;
}

export class VerifyEmailCodeDto extends EmailDto {
  @IsString()
  @Matches(new RegExp(`^\\d{${EMAIL_VERIFICATION_CODE_DIGITS}}$`), {
    message: `Enter the ${EMAIL_VERIFICATION_CODE_DIGITS} digit code.`,
  })
  code: string;
}

export class EmailVerificationTokenResponseDto {
  verificationToken: string;
}

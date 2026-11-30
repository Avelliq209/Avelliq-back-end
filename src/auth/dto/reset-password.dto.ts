import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

import { NewPasswordField } from './validators';

export class ResetPasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  token: string;

  @NewPasswordField()
  password: string;
}

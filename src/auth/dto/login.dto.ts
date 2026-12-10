import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

import { Role } from '../../generated/prisma/enums';
import { EmailField } from './validators';

export class LoginDto {
  @EmailField()
  email: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password: string;

  @IsOptional()
  @IsBoolean()
  rememberMe = false;

  /** The sign-in tab the user chose; an account can only sign in from its own role's tab. */
  @IsEnum(Role)
  role: Role;
}

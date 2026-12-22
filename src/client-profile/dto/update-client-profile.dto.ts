import { applyDecorators } from '@nestjs/common';
import { Transform, type TransformFnParams } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

import { IfPresent, PHONE_PATTERN, TextField } from '../../auth/dto/validators';
import { trimString } from '../../common/validation/transforms';

const blankToNull = (params: TransformFnParams): unknown =>
  trimString(params) || null;

/** Left out keeps the saved value; null or blank clears it. */
const ClearableText = (maxLength: number) =>
  applyDecorators(
    IsOptional(),
    Transform(blankToNull),
    IsString(),
    MaxLength(maxLength),
  );

export class UpdateClientProfileDto {
  @IfPresent()
  @TextField(100, 2)
  fullName?: string;

  @ClearableText(20)
  @Matches(PHONE_PATTERN, { message: 'Enter a valid phone number.' })
  phoneNumber?: string | null;

  @ClearableText(100)
  city?: string | null;

  @ClearableText(200)
  homeAddress?: string | null;
}

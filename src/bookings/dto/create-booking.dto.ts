import { Transform, Type } from 'class-transformer';
import {
  IsDate,
  IsString,
  IsTimeZone,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

import { PhoneField, TextField } from '../../auth/dto/validators';
import { trimString } from '../../common/validation/transforms';

export class BookingCareDetailsDto {
  @TextField(80)
  recipient: string;

  @TextField(200)
  address: string;

  @TextField(100)
  city: string;

  @Transform(trimString)
  @IsString()
  @Matches(/^\d{5}(-\d{4})?$/, { message: 'Enter a valid zip code.' })
  zipCode: string;

  @TextField(100)
  contactName: string;

  @PhoneField()
  contactPhone: string;

  @TextField(500, 0)
  notes: string;
}

export type BookingCareDetails = {
  [Key in keyof BookingCareDetailsDto]: BookingCareDetailsDto[Key];
};

export class CreateBookingDto {
  @IsUUID('4')
  professionalId: string;

  @Type(() => Date)
  @IsDate()
  startsAt: Date;

  @Type(() => Date)
  @IsDate()
  endsAt: Date;

  /** The client's IANA zone, so the server can check the weekday they picked. */
  @IsTimeZone()
  timeZone: string;

  @ValidateNested()
  @Type(() => BookingCareDetailsDto)
  care: BookingCareDetailsDto;

  /** From stripe.createConfirmationToken on the client; card details never reach this server. */
  @IsString()
  @MaxLength(255)
  @Matches(/^ctoken_\w+$/, { message: 'Add a payment method.' })
  confirmationTokenId: string;
}

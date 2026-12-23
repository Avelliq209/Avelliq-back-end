import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';

import { trimString } from '../../common/validation/transforms';

export class SearchDto {
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  query: string;
}

export class ProfessionalResultDto {
  /** The professional's user id. */
  id: string;
  name: string;
  role: string;
  serviceCategory: string;
}

export class BookingResultDto {
  /** The booking reference; the database id is never exposed. */
  id: string;
  /** The other person on the booking: the professional for clients, the client for professionals. */
  personName: string;
  serviceCategory: string;
  startsAt: string;
  isCancelled: boolean;
}

export class CareRequestResultDto {
  id: string;
  serviceCategory: string;
  location: string;
  /** YYYY-MM-DD. */
  startDate: string;
}

/** Each list holds the few best matches; professionals only search their bookings. */
export class SearchResultsDto {
  professionals: ProfessionalResultDto[];
  bookings: BookingResultDto[];
  careRequests: CareRequestResultDto[];
}

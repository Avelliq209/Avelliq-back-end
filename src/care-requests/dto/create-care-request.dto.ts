import { Transform } from 'class-transformer';
import { IsIn, IsISO8601 } from 'class-validator';

import {
  type ServiceCategory,
  SERVICE_CATEGORIES,
} from '../../auth/professional-options';
import { ChoicesField, TextField } from '../../auth/dto/validators';
import { trimString } from '../../common/validation/transforms';
import {
  HOURS_PER_SESSION,
  NUMBER_OF_CHILDREN,
  TIMES_OF_DAY,
} from '../care-request-options';

export class CreateCareRequestDto {
  @IsIn(SERVICE_CATEGORIES, { message: 'Select a service.' })
  serviceType: ServiceCategory;

  @IsIn(HOURS_PER_SESSION, { message: 'Select how many hours per session.' })
  hoursPerSession: (typeof HOURS_PER_SESSION)[number];

  @IsIn(NUMBER_OF_CHILDREN, { message: 'Select how many children.' })
  numberOfChildren: (typeof NUMBER_OF_CHILDREN)[number];

  @TextField(100, 0)
  childrenAges: string;

  @TextField(100)
  location: string;

  /** A calendar date, YYYY-MM-DD. */
  @Transform(trimString)
  @IsISO8601({ strict: true }, { message: 'Choose a start date.' })
  startDate: string;

  @ChoicesField(TIMES_OF_DAY, 'Select at least one time of day.')
  timeOfDay: (typeof TIMES_OF_DAY)[number][];

  @TextField(1000, 0)
  specialRequirements: string;
}

/** Kept encrypted, since special requirements can describe health needs. */
export type CareRequestDetails = Pick<
  CreateCareRequestDto,
  | 'hoursPerSession'
  | 'numberOfChildren'
  | 'childrenAges'
  | 'timeOfDay'
  | 'specialRequirements'
>;

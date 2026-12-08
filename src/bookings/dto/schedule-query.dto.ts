import { Type } from 'class-transformer';
import { IsDate } from 'class-validator';

/** Instants, not calendar dates: the client works out its local week and sends its bounds. */
export class ScheduleQueryDto {
  @Type(() => Date)
  @IsDate()
  from: Date;

  @Type(() => Date)
  @IsDate()
  to: Date;
}

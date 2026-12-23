import { Type } from 'class-transformer';
import { IsBoolean, IsDate } from 'class-validator';

/** Instants, not calendar dates: the client works out the bounds of the professional's local day. */
export class CreateBlockedTimeDto {
  @Type(() => Date)
  @IsDate()
  startsAt: Date;

  @Type(() => Date)
  @IsDate()
  endsAt: Date;

  /** Only changes how the block is labelled. */
  @IsBoolean()
  isFullDay: boolean;
}

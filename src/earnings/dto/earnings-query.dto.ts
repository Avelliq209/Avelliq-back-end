import { IsTimeZone } from 'class-validator';

export class EarningsQueryDto {
  /** Months are split at midnight in this zone, so totals match the dates the professional sees. */
  @IsTimeZone()
  timeZone: string;
}

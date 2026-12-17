import { Type } from 'class-transformer';
import { IsDate, IsTimeZone } from 'class-validator';

/** The end follows from the booked length, so the price never changes. */
export class RescheduleBookingDto {
  @Type(() => Date)
  @IsDate()
  startsAt: Date;

  /** The client's IANA zone, so the server can check the weekday they picked. */
  @IsTimeZone()
  timeZone: string;
}

import { IsBoolean } from 'class-validator';

export class CancelBookingDto {
  /** Whether the client was shown a refund, so one never lapses between the prompt and the click. */
  @IsBoolean()
  refundExpected: boolean;
}

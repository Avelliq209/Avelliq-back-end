export interface BlockedTimeDto {
  id: string;
  startsAt: Date;
  endsAt: Date;
  isFullDay: boolean;
}

/** What clients see: when the professional is away, and nothing else. */
export type UnavailableTimeDto = Pick<BlockedTimeDto, 'startsAt' | 'endsAt'>;

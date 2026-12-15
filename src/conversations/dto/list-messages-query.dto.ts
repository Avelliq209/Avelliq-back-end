import { IsOptional, IsUUID } from 'class-validator';

export class ListMessagesQueryDto {
  /** Returns the page of messages sent before this one; omit it for the latest page. */
  @IsOptional()
  @IsUUID()
  before?: string;
}

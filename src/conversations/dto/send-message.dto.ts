import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';

import { trimString } from '../../common/validation/transforms';

/** Mirrored by MAX_LENGTH in the client's reply composer. */
const MAX_MESSAGE_LENGTH = 1000;

export class SendMessageDto {
  /** Chosen by the sender, so a message shown before it is saved matches its saved copy. */
  @IsUUID()
  id: string;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Write a message first.' })
  @MaxLength(MAX_MESSAGE_LENGTH, {
    message: `Messages can be up to ${MAX_MESSAGE_LENGTH} characters.`,
  })
  body: string;
}

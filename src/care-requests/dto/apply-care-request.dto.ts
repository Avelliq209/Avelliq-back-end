import { TextField } from '../../auth/dto/validators';

export class ApplyCareRequestDto {
  /** A short note to the client; may be empty. */
  @TextField(500, 0)
  message: string;
}

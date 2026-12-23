import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

import { TextField } from '../../auth/dto/validators';

export const MIN_RATING = 1;
export const MAX_RATING = 5;

export class CreateReviewDto {
  @IsInt({ message: 'Choose a rating from 1 to 5 stars.' })
  @Min(MIN_RATING, { message: 'Choose a rating from 1 to 5 stars.' })
  @Max(MAX_RATING, { message: 'Choose a rating from 1 to 5 stars.' })
  rating: number;

  @TextField(1000, 0)
  comment: string;
}

export class ReplyToReviewDto {
  @TextField(500)
  reply: string;
}

export class ReportReviewDto {
  @TextField(500)
  reason: string;
}

export class ReviewPageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}

export class ReceivedReviewsQueryDto extends ReviewPageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(MIN_RATING)
  @Max(MAX_RATING)
  rating?: number;
}

import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Min } from 'class-validator';

export class CareRequestPageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}

export const PROFESSIONAL_CARE_REQUEST_VIEWS = ['open', 'applied'] as const;
export type ProfessionalCareRequestView =
  (typeof PROFESSIONAL_CARE_REQUEST_VIEWS)[number];

export class ProfessionalCareRequestQueryDto extends CareRequestPageQueryDto {
  /** Open requests the professional has not applied to, or the ones they have. */
  @IsOptional()
  @IsIn(PROFESSIONAL_CARE_REQUEST_VIEWS)
  view?: ProfessionalCareRequestView;
}

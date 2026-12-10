import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import {
  SERVICE_CATEGORIES,
  type ServiceCategory,
} from '../../auth/professional-options';
import { trimString } from '../../common/validation/transforms';

export const ADMIN_DEFAULT_PAGE_SIZE = 8;
export const ADMIN_MAX_PAGE_SIZE = 50;

export const USER_STATUSES = ['active', 'pending', 'suspended'] as const;
export type AdminUserStatus = (typeof USER_STATUSES)[number];

export const JOINED_WITHIN = ['7-days', '30-days', '90-days'] as const;
export type JoinedWithin = (typeof JOINED_WITHIN)[number];

export const VERIFICATION_FILTERS = [
  'verified',
  'pending-review',
  'action-required',
  'needs-attention',
] as const;
export type VerificationFilter = (typeof VERIFICATION_FILTERS)[number];

class AdminPageQueryDto {
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(ADMIN_MAX_PAGE_SIZE)
  pageSize = ADMIN_DEFAULT_PAGE_SIZE;
}

export class AdminUsersQueryDto extends AdminPageQueryDto {
  @IsOptional()
  @IsIn(USER_STATUSES)
  status?: AdminUserStatus;

  @IsOptional()
  @IsIn(JOINED_WITHIN)
  joined?: JoinedWithin;
}

export class AdminProfessionalsQueryDto extends AdminPageQueryDto {
  @IsOptional()
  @IsIn(SERVICE_CATEGORIES)
  service?: ServiceCategory;

  @IsOptional()
  @IsIn(VERIFICATION_FILTERS)
  verification?: VerificationFilter;
}

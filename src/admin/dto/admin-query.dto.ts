import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsISO8601,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

import {
  SERVICE_CATEGORIES,
  type ServiceCategory,
} from '../../auth/professional-options';
import { trimString } from '../../common/validation/transforms';
import { MAX_RATING, MIN_RATING } from '../../reviews/dto/review-input.dto';

export const ADMIN_DEFAULT_PAGE_SIZE = 8;
export const ADMIN_MAX_PAGE_SIZE = 50;

export const USER_STATUSES = ['active', 'pending', 'suspended'] as const;
export type AdminUserStatus = (typeof USER_STATUSES)[number];

export const JOINED_WITHIN = ['7-days', '30-days', '90-days'] as const;
export type JoinedWithin = (typeof JOINED_WITHIN)[number];

export const ADMIN_BOOKING_STATUSES = [
  'upcoming',
  'in-progress',
  'completed',
  'cancelled',
] as const;
export type AdminBookingStatus = (typeof ADMIN_BOOKING_STATUSES)[number];

export const ADMIN_PAYMENT_STATUSES = [
  'paid',
  'pending',
  'refunded',
  'failed',
] as const;
export type AdminPaymentStatus = (typeof ADMIN_PAYMENT_STATUSES)[number];

export const ADMIN_REVIEW_STATUSES = [
  'flagged',
  'published',
  'hidden',
] as const;
export type AdminReviewStatus = (typeof ADMIN_REVIEW_STATUSES)[number];

const MODERATION_DECISIONS = ['published', 'hidden'] as const;

export const VERIFICATION_FILTERS = [
  'verified',
  'pending-review',
  'action-required',
  'needs-attention',
] as const;
export type VerificationFilter = (typeof VERIFICATION_FILTERS)[number];

export const OVERVIEW_PERIODS = [
  '7-days',
  '30-days',
  '90-days',
  'yearly',
] as const;
export type OverviewPeriod = (typeof OVERVIEW_PERIODS)[number];

export const APPLICATION_DECISIONS = ['approved', 'rejected'] as const;
export type ApplicationDecision = (typeof APPLICATION_DECISIONS)[number];

/** Sent as a POST body: admins search by name or email, which must stay out of URLs and request logs. */
class AdminSearchDto {
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  query?: string;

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

export class AdminUsersSearchDto extends AdminSearchDto {
  @IsOptional()
  @IsIn(USER_STATUSES)
  status?: AdminUserStatus;

  @IsOptional()
  @IsIn(JOINED_WITHIN)
  joined?: JoinedWithin;
}

export class AdminProfessionalsSearchDto extends AdminSearchDto {
  @IsOptional()
  @IsIn(SERVICE_CATEGORIES)
  service?: ServiceCategory;

  @IsOptional()
  @IsIn(VERIFICATION_FILTERS)
  verification?: VerificationFilter;
}

export class AdminBookingsSearchDto extends AdminSearchDto {
  @IsOptional()
  @IsIn(ADMIN_BOOKING_STATUSES)
  status?: AdminBookingStatus;

  @IsOptional()
  @IsIn(JOINED_WITHIN)
  booked?: JoinedWithin;
}

export class AdminPaymentsSearchDto extends AdminSearchDto {
  @IsOptional()
  @IsIn(ADMIN_PAYMENT_STATUSES)
  status?: AdminPaymentStatus;

  @IsOptional()
  @IsIn(JOINED_WITHIN)
  created?: JoinedWithin;
}

export class AdminReviewsSearchDto extends AdminSearchDto {
  @IsOptional()
  @IsInt()
  @Min(MIN_RATING)
  @Max(MAX_RATING)
  rating?: number;

  @IsOptional()
  @IsIn(ADMIN_REVIEW_STATUSES)
  status?: AdminReviewStatus;
}

export class ModerateReviewDto {
  @IsIn(MODERATION_DECISIONS)
  status: (typeof MODERATION_DECISIONS)[number];
}

export class DecideApplicationDto {
  @IsIn(APPLICATION_DECISIONS)
  decision: ApplicationDecision;
}

export class AdminOverviewQueryDto {
  @IsIn(OVERVIEW_PERIODS)
  period: OverviewPeriod;
}

export class AdminReportQueryDto {
  /** The last day of the report, in Central Time, e.g. "2026-12-31". */
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'end must be a calendar day' })
  end: string;
}

export class SetSuspensionDto {
  @IsBoolean()
  suspended: boolean;
}

export class AdminCancelBookingDto {
  /** Whether the client gets the whole payment back; otherwise the professional keeps their earnings. */
  @IsBoolean()
  refund: boolean;
}

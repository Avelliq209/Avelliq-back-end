import type { ServiceCategory } from '../../auth/professional-options';
import type { AdminUserStatus } from './admin-query.dto';

export interface AdminPageDto<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export type AdminUserType = 'client' | 'professional';

export interface AdminUserSummaryDto {
  id: string;
  accountId: string;
  name: string;
  email: string;
  isEmailVerified: boolean;
  type: AdminUserType;
  status: AdminUserStatus;
  joinedAt: string;
}

export interface AdminUserActivityDto {
  id: string;
  kind: 'booking' | 'verified' | 'created';
  label: string;
  at: string;
}

export interface AdminUserDetailDto extends AdminUserSummaryDto {
  phone: string;
  location: string;
  /** When the user last signed in or refreshed a session; null if they never have. */
  lastActiveAt: string | null;
  /** Bookings the user made as a client, or took as a professional. */
  bookings: { upcoming: number; completed: number; totalCents: number };
  upcomingBooking: { service: string; startsAt: string } | null;
  activity: AdminUserActivityDto[];
}

export interface AdminUserMetricsDto {
  total: number;
  active: number;
  newThisMonth: number;
  /** Accounts cannot be suspended yet, so this stays 0 until they can. */
  suspended: number;
}

export type VerificationStatus =
  'verified' | 'pending-review' | 'action-required';

export type ProfessionalAvailability = 'available' | 'not-listed';

export interface AdminProfessionalSummaryDto {
  id: string;
  name: string;
  email: string;
  /** Null until the professional's registration names a service that Find Care lists. */
  service: ServiceCategory | null;
  serviceArea: string;
  verification: VerificationStatus;
  availability: ProfessionalAvailability;
  joinedAt: string;
}

export type CredentialKind = 'email' | 'background-check' | 'qualification';

export type CredentialStatus = 'verified' | 'awaiting-review' | 'rejected';

export interface AdminCredentialDto {
  kind: CredentialKind;
  status: CredentialStatus;
  /** When it was verified, or submitted while it waits; null when that time is not recorded. */
  at: string | null;
}

export interface AdminProfessionalActivityDto {
  id: string;
  kind: 'verified' | 'submitted' | 'created';
  label: string;
  at: string;
}

export interface AdminProfessionalDetailDto extends AdminProfessionalSummaryDto {
  credentials: AdminCredentialDto[];
  activity: AdminProfessionalActivityDto[];
}

export interface AdminProfessionalMetricsDto {
  total: number;
  verified: number;
  pendingReview: number;
  actionRequired: number;
}

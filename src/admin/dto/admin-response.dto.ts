import type { ReviewDto } from '../../reviews/dto/review.dto';
import type { ServiceCategory } from '../../auth/professional-options';
import type {
  AdminBookingStatus,
  AdminPaymentStatus,
  AdminReviewStatus,
  AdminUserStatus,
} from './admin-query.dto';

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
  kind: 'booking' | 'verified' | 'created' | 'suspended';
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
  suspended: number;
}

export type VerificationStatus =
  'verified' | 'pending-review' | 'action-required';

export type ProfessionalAvailability = 'available' | 'not-listed' | 'suspended';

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

export interface AdminBookingPartiesDto {
  /** The booking reference; the database id is never exposed. */
  id: string;
  service: ServiceCategory;
  client: string;
  professional: string;
}

export interface AdminBookingSummaryDto extends AdminBookingPartiesDto {
  totalCents: number;
  status: AdminBookingStatus;
  bookedAt: string;
}

export interface AdminBookingDetailDto extends AdminBookingSummaryDto {
  serviceDetail: string;
  location: string;
  startsAt: string;
  endsAt: string;
  hours: number;
  /** Whole US dollars. */
  hourlyRate: number;
  careAmountCents: number;
  serviceFeeCents: number;
  /** e.g. "Visa ending in 4242"; empty when no card was charged. */
  paymentMethod: string;
  paidAt: string | null;
  refundedAt: string | null;
}

export interface AdminBookingEventDto {
  bookingId: string;
  kind: 'booked' | 'cancelled';
  at: string;
}

export interface AdminBookingMetricsDto {
  upcoming: number;
  inProgress: number;
  completed: number;
  cancelled: number;
  latestEvent: AdminBookingEventDto | null;
}

/** Each booking has one payment, so the booking reference identifies it. */
export interface AdminPaymentDto extends AdminBookingPartiesDto {
  amountCents: number;
  status: AdminPaymentStatus;
  /** e.g. "Visa ending in 4242"; empty until a card is known. */
  method: string;
  /** Finds the payment in the Stripe dashboard. */
  stripePaymentId: string | null;
  createdAt: string;
  paidAt: string | null;
  refundedAt: string | null;
  failedAt: string | null;
}

export interface AdminPaymentMetricsDto {
  /** Paid and not refunded, including late cancellations that kept the payment. */
  collectedCents: number;
  pendingCents: number;
  refundedCents: number;
  failedCount: number;
}

export interface AdminReviewDto
  extends ReviewDto, Omit<AdminBookingPartiesDto, 'id'> {
  /** The booking reference. */
  bookingId: string;
  status: AdminReviewStatus;
  /** Why the professional reported it; kept after an admin decides. */
  report: { reason: string; at: string } | null;
  /** When an admin last kept, hid or restored it. */
  moderatedAt: string | null;
}

export interface AdminReviewMetricsDto {
  /** Leaves out hidden reviews; null until there is one to average. */
  averageRating: number | null;
  total: number;
  flagged: number;
  hidden: number;
}

export interface AdminOverviewTotalDto {
  value: number;
  /** Percentage change; null when there is nothing to compare with. */
  change: number | null;
}

export interface AdminOverviewTotalsDto {
  /** Clients and professionals of all time; staff are left out. */
  users: AdminOverviewTotalDto;
  professionals: AdminOverviewTotalDto;
  /** Booked in the period. */
  bookings: AdminOverviewTotalDto;
  /** What clients paid in the period and was not refunded, including the professionals' share. */
  revenueCents: AdminOverviewTotalDto;
}

export interface AdminGrowthPointDto {
  /** The first day of the day, week or month, e.g. "2026-12-01", in Central Time. */
  start: string;
  /** Everyone who had joined by the end of it. */
  users: number;
  bookings: number;
  revenueCents: number;
}

export interface AdminTopServiceDto {
  service: ServiceCategory;
  bookings: number;
  /** Whole percentage of all bookings. */
  share: number;
}

/** `status` is where the booking, payment, account or review stands now. */
export type AdminActivityDto = {
  id: string;
  /** The person behind the event: the client, or the professional who applied. */
  name: string;
  at: string;
} & (
  | { kind: 'booking'; service: ServiceCategory; status: AdminBookingStatus }
  | { kind: 'payment'; amountCents: number; status: 'paid' | 'refunded' }
  | { kind: 'registration'; status: AdminUserStatus }
  | { kind: 'application'; status: VerificationStatus }
  | { kind: 'review'; rating: number; status: AdminReviewStatus }
);

export interface AdminServicePerformanceDto {
  service: ServiceCategory;
  bookings: number;
  /** Everything clients paid, including anything refunded since. */
  grossCents: number;
}

export interface AdminReportPeriodDto {
  /** First and last days in Central Time, e.g. "2026-12-02". */
  start: string;
  end: string;
  /** Bookings made in each equal part of the period. */
  bookingVolume: number[];
  /** Where the period's bookings stand now. */
  outcomes: Record<AdminBookingStatus, number>;
  services: AdminServicePerformanceDto[];
  /** Of the reviews left in the period; null when there are none. */
  averageRating: number | null;
}

export interface AdminReportDto {
  current: AdminReportPeriodDto;
  prior: AdminReportPeriodDto;
}

import type { BookingSummaryDto } from '../../bookings/dto/booking-summary.dto';

export class DashboardHeaderDto {
  fullName: string;
  firstName: string;
  /** A professional's "City, ST", or the city an older client account gave at sign-up; null otherwise. */
  location: string | null;
  unreadNotifications: number;
}

export class DashboardOverviewDto {
  upcomingBookings: number;
  nextBooking: BookingSummaryDto | null;
  activeCareRequests: number;
  /** Applications to open care requests that the client has not opened yet. */
  newApplicants: number;
  savedProfessionals: number;
  unreadMessages: number;
}

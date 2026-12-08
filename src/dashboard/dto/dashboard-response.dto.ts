import type { BookingSummaryDto } from '../../bookings/dto/booking-summary.dto';

export class DashboardHeaderDto {
  fullName: string;
  firstName: string;
  /** A client's city as entered at sign-up, or a professional's "City, ST"; null for other roles. */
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

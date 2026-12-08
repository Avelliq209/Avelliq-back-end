import type { Prisma } from '../../generated/prisma/client';
import type { BookingStatus } from '../../generated/prisma/enums';

export class BookingProfessionalDto {
  id: string;
  fullName: string;
  firstName: string;
  /** No photo storage yet: the client shows initials when this is null. */
  photoUrl: string | null;
}

export class BookingSummaryDto {
  /** The booking reference, e.g. "AV-261208-7KQ2"; the database id is never exposed. */
  id: string;
  status: Lowercase<BookingStatus>;
  serviceCategory: string;
  serviceDetail: string;
  location: string;
  startsAt: string;
  endsAt: string;
  professional: BookingProfessionalDto;
}

export const BOOKING_SUMMARY_SELECT = {
  reference: true,
  status: true,
  serviceCategory: true,
  serviceDetail: true,
  location: true,
  startsAt: true,
  endsAt: true,
  professional: {
    select: {
      id: true,
      email: true,
      professionalProfile: { select: { firstName: true, lastName: true } },
    },
  },
} satisfies Prisma.BookingSelect;

export type BookingForSummary = Prisma.BookingGetPayload<{
  select: typeof BOOKING_SUMMARY_SELECT;
}>;

export function toBookingSummary(
  booking: BookingForSummary,
): BookingSummaryDto {
  const { professional } = booking;
  const profile = professional.professionalProfile;
  const firstName = profile?.firstName ?? professional.email;

  return {
    id: booking.reference,
    status: booking.status.toLowerCase() as Lowercase<BookingStatus>,
    serviceCategory: booking.serviceCategory,
    serviceDetail: booking.serviceDetail,
    location: booking.location,
    startsAt: booking.startsAt.toISOString(),
    endsAt: booking.endsAt.toISOString(),
    professional: {
      id: professional.id,
      fullName: profile
        ? `${profile.firstName} ${profile.lastName}`
        : firstName,
      firstName,
      photoUrl: null,
    },
  };
}

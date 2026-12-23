import type { Prisma } from '../../generated/prisma/client';
import type { BookingStatus } from '../../generated/prisma/enums';
import type { BookingCareDetails } from './create-booking.dto';

const CENTS_PER_DOLLAR = 100;
const HOUR_MS = 3_600_000;
/** The client's email is never shown to professionals. */
const CLIENT_NAME_FALLBACK = 'Client';

export class ProfessionalBookingClientDto {
  id: string;
  fullName: string;
}

/** What the professional needs to do the job; the client's contact phone stays private. */
export type ProfessionalBookingCareDto = Pick<
  BookingCareDetails,
  'recipient' | 'address' | 'city' | 'zipCode' | 'notes'
>;

/** A booking from the professional's side, where it is a job. */
export class ProfessionalBookingDto {
  /** The booking reference, e.g. "AV-261208-7KQ2"; the database id is never exposed. */
  id: string;
  status: Lowercase<BookingStatus>;
  serviceCategory: string;
  serviceDetail: string;
  location: string;
  startsAt: string;
  endsAt: string;
  hours: number;
  hourlyRate: number;
  /** US dollars the professional earns for the care; the client's service fee is left out. */
  amount: number;
  /** Paid with a cancelled status means a late cancellation, which the professional still earns. */
  payment: 'unpaid' | 'paid' | 'refunded';
  client: ProfessionalBookingClientDto;
  care: ProfessionalBookingCareDto;
}

export const PROFESSIONAL_BOOKING_SELECT = {
  reference: true,
  status: true,
  serviceCategory: true,
  serviceDetail: true,
  location: true,
  startsAt: true,
  endsAt: true,
  careDetails: true,
  hourlyRate: true,
  careAmountCents: true,
  paidAt: true,
  refundedAt: true,
  client: {
    select: {
      id: true,
      clientProfile: { select: { fullName: true } },
    },
  },
} satisfies Prisma.BookingSelect;

export type BookingForProfessional = Prisma.BookingGetPayload<{
  select: typeof PROFESSIONAL_BOOKING_SELECT;
}>;

function paymentState({
  paidAt,
  refundedAt,
}: Pick<
  BookingForProfessional,
  'paidAt' | 'refundedAt'
>): ProfessionalBookingDto['payment'] {
  if (refundedAt) return 'refunded';
  return paidAt ? 'paid' : 'unpaid';
}

export function toProfessionalBooking(
  booking: BookingForProfessional,
  { recipient, address, city, zipCode, notes }: BookingCareDetails,
): ProfessionalBookingDto {
  const { client } = booking;

  return {
    id: booking.reference,
    status: booking.status.toLowerCase() as Lowercase<BookingStatus>,
    serviceCategory: booking.serviceCategory,
    serviceDetail: booking.serviceDetail,
    location: booking.location,
    startsAt: booking.startsAt.toISOString(),
    endsAt: booking.endsAt.toISOString(),
    hours: (booking.endsAt.getTime() - booking.startsAt.getTime()) / HOUR_MS,
    hourlyRate: booking.hourlyRate,
    amount: booking.careAmountCents / CENTS_PER_DOLLAR,
    payment: paymentState(booking),
    client: {
      id: client.id,
      fullName: client.clientProfile?.fullName ?? CLIENT_NAME_FALLBACK,
    },
    care: { recipient, address, city, zipCode, notes },
  };
}

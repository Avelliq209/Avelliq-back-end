import type { Prisma } from '../generated/prisma/client';
import {
  type BookingParties,
  formatBookingDate,
  formatBookingDateTime,
  notificationTemplates,
} from '../notifications/notification-templates';
import type { NotificationDelivery } from '../notifications/notifications.service';

export const BOOKING_PARTIES_SELECT = {
  clientId: true,
  professionalId: true,
  startsAt: true,
  timeZone: true,
  totalCents: true,
  client: {
    select: { email: true, clientProfile: { select: { fullName: true } } },
  },
  professional: {
    select: {
      email: true,
      professionalProfile: { select: { firstName: true, lastName: true } },
    },
  },
} satisfies Prisma.BookingSelect;

export type BookingWithParties = Prisma.BookingGetPayload<{
  select: typeof BOOKING_PARTIES_SELECT;
}>;

export type PaymentOutcome = 'paid' | 'cancelled';

function partiesOf(booking: BookingWithParties): BookingParties {
  const { client, professional } = booking;
  const pro = professional.professionalProfile;
  return {
    clientName: client.clientProfile?.fullName ?? client.email,
    professionalName: pro
      ? `${pro.firstName} ${pro.lastName}`
      : professional.email,
    date: formatBookingDate(booking.startsAt, booking.timeZone),
  };
}

/** Who hears about a booking's payment settling, and what they are told. */
export function bookingNotifications(
  booking: BookingWithParties,
  outcome: PaymentOutcome,
): NotificationDelivery[] {
  const parties = partiesOf(booking);
  const { clientId, professionalId } = booking;

  if (outcome === 'cancelled') {
    return [
      { userId: clientId, ...notificationTemplates.bookingCancelled(parties) },
    ];
  }
  return [
    { userId: clientId, ...notificationTemplates.bookingConfirmed(parties) },
    {
      userId: clientId,
      ...notificationTemplates.paymentSucceeded(booking.totalCents),
    },
    { userId: professionalId, ...notificationTemplates.newBooking(parties) },
  ];
}

const refundNotifications = (
  { clientId, totalCents }: BookingWithParties,
  refunded: boolean,
): NotificationDelivery[] =>
  refunded
    ? [{ userId: clientId, ...notificationTemplates.refundIssued(totalCents) }]
    : [];

export function cancellationNotifications(
  booking: BookingWithParties,
  refunded: boolean,
): NotificationDelivery[] {
  const parties = partiesOf(booking);
  const { clientId, professionalId } = booking;

  return [
    {
      userId: clientId,
      ...notificationTemplates.cancellationConfirmed(parties),
    },
    ...refundNotifications(booking, refunded),
    {
      userId: professionalId,
      ...notificationTemplates.bookingCancelledByClient(parties),
    },
  ];
}

export function adminCancellationNotifications(
  booking: BookingWithParties,
  refunded: boolean,
): NotificationDelivery[] {
  const parties = partiesOf(booking);
  const { clientId, professionalId } = booking;

  return [
    {
      userId: clientId,
      ...notificationTemplates.clientBookingCancelledByAvelliq(parties),
    },
    ...refundNotifications(booking, refunded),
    {
      userId: professionalId,
      ...notificationTemplates.professionalBookingCancelledByAvelliq(parties),
    },
  ];
}

/** Takes the booking after the move; both times are read in the zone it is now booked in. */
export function rescheduleNotifications(
  booking: BookingWithParties,
  previousStart: Date,
): NotificationDelivery[] {
  const parties = partiesOf(booking);
  const { clientId, professionalId, startsAt, timeZone } = booking;
  const move = {
    from: formatBookingDateTime(previousStart, timeZone),
    to: formatBookingDateTime(startsAt, timeZone),
  };

  return [
    {
      userId: clientId,
      ...notificationTemplates.rescheduleConfirmed(parties, move),
    },
    {
      userId: professionalId,
      ...notificationTemplates.bookingRescheduledByClient(parties, move),
    },
  ];
}

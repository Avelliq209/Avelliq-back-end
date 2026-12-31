import { getCategoryLabelFor } from '../auth/professional-options';
import type { NotificationCategory, Role } from '../generated/prisma/enums';

export interface NotificationContent {
  category: NotificationCategory;
  title: string;
  body: string;
  href: string | null;
  /** Security notices reach users who turned in-app notifications off. */
  isEssential?: true;
}

/** Web app paths; they mirror ROUTES in avelliq-client. */
const LINKS = {
  clientBookings: '/dashboard/bookings',
  clientPayments: '/dashboard/payments',
  clientFindCare: '/dashboard/find-care',
  clientCareRequests: '/dashboard/care-requests',
  clientSettings: '/dashboard/settings',
  clientMessages: '/dashboard/messages',
  professionalBookings: '/professional/bookings',
  professionalProfile: '/professional/profile',
  professionalEarnings: '/professional/earnings',
  professionalReviews: '/professional/reviews',
  professionalSettings: '/professional/settings',
  professionalMessages: '/professional/messages',
  professionalHelp: '/professional/help',
} as const;

const currencyFormat = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

export const formatCents = (cents: number) =>
  currencyFormat.format(cents / 100);

/** The booking's date as its participants read it, in the time zone it was booked in. */
export const formatBookingDate = (startsAt: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone,
  }).format(startsAt);

/** Like formatBookingDate with the time, for changes that may stay on the same day. */
export const formatBookingDateTime = (startsAt: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  }).format(startsAt);

export interface BookingMove {
  from: string;
  to: string;
}

export interface BookingParties {
  clientName: string;
  professionalName: string;
  date: string;
}

/** The page where `role` reads their conversation with the contact. */
export const conversationLink = (role: Role, contactId: string) =>
  `${role === 'PROFESSIONAL' ? LINKS.professionalMessages : LINKS.clientMessages}/${contactId}`;

export const notificationTemplates = {
  welcome(role: Role): NotificationContent {
    return role === 'PROFESSIONAL'
      ? {
          category: 'ACCOUNT',
          title: 'Welcome to Avelliq',
          body: 'Complete your profile so clients can find and book you.',
          href: LINKS.professionalProfile,
        }
      : {
          category: 'ACCOUNT',
          title: 'Welcome to Avelliq',
          body: 'Find trusted care near you and book in a few steps.',
          href: LINKS.clientFindCare,
        };
  },

  passwordChanged(role: Role): NotificationContent {
    return {
      category: 'ACCOUNT',
      title: 'Password changed',
      body: "Your password was changed and you were signed out on other devices. If this wasn't you, contact support.",
      href:
        role === 'PROFESSIONAL'
          ? LINKS.professionalSettings
          : LINKS.clientSettings,
      isEssential: true,
    };
  },

  applicationApproved(): NotificationContent {
    return {
      category: 'ACCOUNT',
      title: 'Application approved',
      body: 'You are now a verified professional. Clients can find and book you once your profile details are filled in.',
      href: LINKS.professionalProfile,
    };
  },

  applicationRejected(): NotificationContent {
    return {
      category: 'ACCOUNT',
      title: 'Application not approved',
      body: "We couldn't approve your application, so clients can't find your profile. Contact support to find out what to do next.",
      href: LINKS.professionalHelp,
    };
  },

  profileUpdated(): NotificationContent {
    return {
      category: 'ACCOUNT',
      title: 'Profile updated',
      body: 'Your profile changes have been saved.',
      href: LINKS.professionalProfile,
    };
  },

  profileSaved(): NotificationContent {
    return {
      category: 'ACCOUNT',
      title: 'Your profile was saved',
      body: 'A client added you to their saved professionals.',
      href: LINKS.professionalProfile,
    };
  },

  reviewReceived(rating: number): NotificationContent {
    return {
      category: 'BOOKING',
      title: 'New review',
      body: `A client rated your care ${rating} out of 5 stars.`,
      href: LINKS.professionalReviews,
    };
  },

  reviewReplied(professionalFirstName: string): NotificationContent {
    return {
      category: 'BOOKING',
      title: 'Reply to your review',
      body: `${professionalFirstName} replied to your review.`,
      href: LINKS.clientBookings,
    };
  },

  /** Leaves the message text out, so it stays in the conversation only. */
  newMessage(
    senderName: string,
    href: string,
  ): NotificationContent & { href: string } {
    return {
      category: 'MESSAGE',
      title: 'New message',
      body: `${senderName} sent you a message.`,
      href,
    };
  },

  careRequestApplication(
    professionalFirstName: string,
    serviceCategory: string,
  ): NotificationContent {
    return {
      category: 'BOOKING',
      title: 'New applicant',
      body: `${professionalFirstName} applied to your ${getCategoryLabelFor(serviceCategory).toLowerCase()} request.`,
      href: LINKS.clientCareRequests,
    };
  },

  bookingConfirmed({
    professionalName,
    date,
  }: BookingParties): NotificationContent {
    return {
      category: 'BOOKING',
      title: 'Booking confirmed',
      body: `Your booking with ${professionalName} for ${date} has been confirmed.`,
      href: LINKS.clientBookings,
    };
  },

  paymentSucceeded(totalCents: number): NotificationContent {
    return {
      category: 'PAYMENT',
      title: 'Payment successful',
      body: `Your payment of ${formatCents(totalCents)} was processed successfully.`,
      href: LINKS.clientPayments,
    };
  },

  newBooking({ clientName, date }: BookingParties): NotificationContent {
    return {
      category: 'BOOKING',
      title: 'New booking',
      body: `${clientName} booked you for ${date}.`,
      href: LINKS.professionalBookings,
    };
  },

  bookingCancelled({
    professionalName,
    date,
  }: BookingParties): NotificationContent {
    return {
      category: 'BOOKING',
      title: 'Booking cancelled',
      body: `Your booking with ${professionalName} for ${date} was cancelled because the payment didn't go through.`,
      href: LINKS.clientBookings,
    };
  },

  cancellationConfirmed({
    professionalName,
    date,
  }: BookingParties): NotificationContent {
    return {
      category: 'BOOKING',
      title: 'Booking cancelled',
      body: `You cancelled your booking with ${professionalName} for ${date}.`,
      href: LINKS.clientBookings,
    };
  },

  clientBookingCancelledByAvelliq({
    professionalName,
    date,
  }: BookingParties): NotificationContent {
    return {
      category: 'BOOKING',
      title: 'Booking cancelled',
      body: `Avelliq cancelled your booking with ${professionalName} for ${date}. Contact support if you have questions.`,
      href: LINKS.clientBookings,
    };
  },

  professionalBookingCancelledByAvelliq({
    clientName,
    date,
  }: BookingParties): NotificationContent {
    return {
      category: 'BOOKING',
      title: 'Booking cancelled',
      body: `Avelliq cancelled ${clientName}'s booking with you for ${date}. Contact support if you have questions.`,
      href: LINKS.professionalBookings,
    };
  },

  refundIssued(totalCents: number): NotificationContent {
    return {
      category: 'PAYMENT',
      title: 'Refund issued',
      body: `Your refund of ${formatCents(totalCents)} is on its way to your card. It can take 5 to 10 business days to appear.`,
      href: LINKS.clientPayments,
    };
  },

  payoutSent(amountCents: number, date: string): NotificationContent {
    return {
      category: 'PAYMENT',
      title: 'Payout sent',
      body: `${formatCents(amountCents)} for your ${date} booking is on its way to your bank account.`,
      href: LINKS.professionalEarnings,
    };
  },

  rescheduleConfirmed(
    { professionalName }: BookingParties,
    { from, to }: BookingMove,
  ): NotificationContent {
    return {
      category: 'BOOKING',
      title: 'Booking rescheduled',
      body: `Your booking with ${professionalName} moved from ${from} to ${to}.`,
      href: LINKS.clientBookings,
    };
  },

  bookingRescheduledByClient(
    { clientName }: BookingParties,
    { from, to }: BookingMove,
  ): NotificationContent {
    return {
      category: 'BOOKING',
      title: 'Booking rescheduled',
      body: `${clientName} moved their booking with you from ${from} to ${to}.`,
      href: LINKS.professionalBookings,
    };
  },

  bookingCancelledByClient({
    clientName,
    date,
  }: BookingParties): NotificationContent {
    return {
      category: 'BOOKING',
      title: 'Booking cancelled',
      body: `${clientName} cancelled their booking with you for ${date}.`,
      href: LINKS.professionalBookings,
    };
  },
};

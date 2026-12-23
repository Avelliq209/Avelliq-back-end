import {
  getCategoryLabelFor,
  SERVICE_CATEGORIES,
} from '../auth/professional-options';
import { insensitive } from '../common/search/search-words';
import type { Prisma } from '../generated/prisma/client';

/** Categories are stored as slugs, but people type the label they see. */
export const matchesCategory = (word: string) => ({
  serviceCategory: {
    in: SERVICE_CATEGORIES.filter((category) =>
      getCategoryLabelFor(category).toLowerCase().includes(word.toLowerCase()),
    ),
  },
});

export const matchesBooking = (word: string): Prisma.BookingWhereInput[] => [
  { reference: insensitive(word) },
  { serviceDetail: insensitive(word) },
  matchesCategory(word),
];

export const matchesBookingClient = (word: string) =>
  ({
    client: { clientProfile: { is: { fullName: insensitive(word) } } },
  }) satisfies Prisma.BookingWhereInput;

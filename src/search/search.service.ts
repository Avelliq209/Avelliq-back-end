import { Injectable } from '@nestjs/common';

import {
  getCategoryLabelFor,
  SERVICE_CATEGORIES,
} from '../auth/professional-options';
import { VISIBLE_BOOKING_STATUSES } from '../bookings/booking-queries';
import { insensitive, searchWords } from '../common/search/search-words';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { matchesProfile } from '../professionals/professional-search';
import { professionalName } from '../professionals/professional-name';
import { LISTED_PROFILE_WHERE } from '../professionals/profile-completion';
import type {
  BookingResultDto,
  CareRequestResultDto,
  ProfessionalResultDto,
  SearchResultsDto,
} from './dto/search.dto';

const RESULTS_PER_TYPE = 5;
/** Mirrors HISTORY_DAYS in avelliq-client's use-professional-schedule.ts; its calendar cannot open older bookings. */
const PROFESSIONAL_HISTORY_DAYS = 180;
const DAY_MS = 24 * 60 * 60 * 1000;
const PROFESSIONAL_NAME_FALLBACK = 'Care professional';
/** The client's email is never shown to professionals. */
const CLIENT_NAME_FALLBACK = 'Client';

const BOOKING_RESULT_SELECT = {
  reference: true,
  status: true,
  serviceCategory: true,
  startsAt: true,
  client: { select: { clientProfile: { select: { fullName: true } } } },
  professional: {
    select: {
      professionalProfile: { select: { firstName: true, lastName: true } },
    },
  },
} satisfies Prisma.BookingSelect;

type BookingMatch = Prisma.BookingGetPayload<{
  select: typeof BOOKING_RESULT_SELECT;
}>;

/** Categories are stored as slugs, but people type the label they see. */
const matchesCategory = (word: string) => ({
  serviceCategory: {
    in: SERVICE_CATEGORIES.filter((category) =>
      getCategoryLabelFor(category).toLowerCase().includes(word.toLowerCase()),
    ),
  },
});

const matchesBooking = (word: string): Prisma.BookingWhereInput[] => [
  { reference: insensitive(word) },
  { serviceDetail: insensitive(word) },
  matchesCategory(word),
];

@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  async searchAsClient(
    clientId: string,
    query: string,
  ): Promise<SearchResultsDto> {
    const words = searchWords(query);
    const [professionals, bookings, careRequests] = await Promise.all([
      this.findProfessionals(words),
      this.findBookings({
        clientId,
        AND: words.map((word) => ({
          OR: [
            ...matchesBooking(word),
            {
              professional: {
                professionalProfile: { is: { OR: matchesProfile(word) } },
              },
            },
          ],
        })),
      }),
      this.findCareRequests(clientId, words),
    ]);

    return {
      professionals,
      bookings: bookings.map((booking) => {
        const profile = booking.professional.professionalProfile;
        return toBookingResult(
          booking,
          profile ? professionalName(profile) : PROFESSIONAL_NAME_FALLBACK,
        );
      }),
      careRequests,
    };
  }

  async searchAsProfessional(
    professionalId: string,
    query: string,
    now = new Date(),
  ): Promise<SearchResultsDto> {
    const bookings = await this.findBookings({
      professionalId,
      startsAt: {
        gte: new Date(now.getTime() - PROFESSIONAL_HISTORY_DAYS * DAY_MS),
      },
      AND: searchWords(query).map((word) => ({
        OR: [
          ...matchesBooking(word),
          {
            client: { clientProfile: { is: { fullName: insensitive(word) } } },
          },
        ],
      })),
    });

    return {
      professionals: [],
      bookings: bookings.map((booking) =>
        toBookingResult(
          booking,
          booking.client.clientProfile?.fullName ?? CLIENT_NAME_FALLBACK,
        ),
      ),
      careRequests: [],
    };
  }

  private async findProfessionals(
    words: string[],
  ): Promise<ProfessionalResultDto[]> {
    const profiles = await this.prisma.professionalProfile.findMany({
      where: {
        AND: [
          LISTED_PROFILE_WHERE,
          ...words.map((word) => ({
            OR: [
              ...matchesProfile(word),
              { city: insensitive(word) },
              { serviceArea: insensitive(word) },
              matchesCategory(word),
            ],
          })),
        ],
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }, { userId: 'asc' }],
      take: RESULTS_PER_TYPE,
      select: {
        userId: true,
        firstName: true,
        lastName: true,
        roleTitle: true,
        serviceCategory: true,
      },
    });

    return profiles.map((profile) => ({
      id: profile.userId,
      name: professionalName(profile),
      role: profile.roleTitle,
      serviceCategory: profile.serviceCategory!,
    }));
  }

  /** Latest first, so bookings still to come lead. */
  private findBookings(
    where: Prisma.BookingWhereInput,
  ): Promise<BookingMatch[]> {
    return this.prisma.booking.findMany({
      where: { ...where, status: { in: VISIBLE_BOOKING_STATUSES } },
      orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
      take: RESULTS_PER_TYPE,
      select: BOOKING_RESULT_SELECT,
    });
  }

  private async findCareRequests(
    clientId: string,
    words: string[],
  ): Promise<CareRequestResultDto[]> {
    const requests = await this.prisma.careRequest.findMany({
      where: {
        clientId,
        // The title holds the category label and the location.
        AND: words.map((word) => ({ title: insensitive(word) })),
      },
      orderBy: { createdAt: 'desc' },
      take: RESULTS_PER_TYPE,
      select: {
        id: true,
        serviceCategory: true,
        location: true,
        startDate: true,
      },
    });

    return requests.map(({ startDate, ...request }) => ({
      ...request,
      startDate: startDate.toISOString().slice(0, 10),
    }));
  }
}

const toBookingResult = (
  { reference, serviceCategory, startsAt, status }: BookingMatch,
  personName: string,
): BookingResultDto => ({
  id: reference,
  personName,
  serviceCategory,
  startsAt: startsAt.toISOString(),
  isCancelled: status === 'CANCELLED',
});

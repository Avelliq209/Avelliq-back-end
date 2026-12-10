import { Injectable } from '@nestjs/common';

import { FieldEncryptionService } from '../common/crypto/field-encryption.service';
import { PrismaService } from '../prisma/prisma.service';
import { VISIBLE_BOOKING_STATUSES } from './booking-queries';
import { assertTimeRange } from './booking-rules';
import type { BookingCareDetails } from './dto/create-booking.dto';
import {
  PROFESSIONAL_BOOKING_SELECT,
  type ProfessionalBookingDto,
  toProfessionalBooking,
} from './dto/professional-booking.dto';

/** A year of history and the booking window ahead fit in one request. */
const MAX_RANGE_DAYS = 366;
const MAX_BOOKINGS_PER_REQUEST = 500;

@Injectable()
export class ProfessionalBookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: FieldEncryptionService,
  ) {}

  /** The professional's bookings starting in [from, to), unpaid checkouts left out, earliest first. */
  async listBookings(
    professionalId: string,
    from: Date,
    to: Date,
  ): Promise<ProfessionalBookingDto[]> {
    assertTimeRange(from, to, MAX_RANGE_DAYS);

    const bookings = await this.prisma.booking.findMany({
      where: {
        professionalId,
        status: { in: VISIBLE_BOOKING_STATUSES },
        startsAt: { gte: from, lt: to },
      },
      orderBy: { startsAt: 'asc' },
      take: MAX_BOOKINGS_PER_REQUEST,
      select: PROFESSIONAL_BOOKING_SELECT,
    });

    return bookings.map((booking) =>
      toProfessionalBooking(
        booking,
        JSON.parse(
          this.encryption.decrypt(booking.careDetails),
        ) as BookingCareDetails,
      ),
    );
  }
}

import { Injectable, NotFoundException } from '@nestjs/common';

import {
  BOOKING_NOT_FOUND_MESSAGE,
  VISIBLE_BOOKING_STATUSES,
} from '../bookings/booking-queries';
import { BookingsService } from '../bookings/bookings.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  ADMIN_BOOKING_DETAIL_SELECT,
  ADMIN_BOOKING_SELECT,
  bookingStatusWhere,
  buildBookingWhere,
  toAdminBooking,
  toAdminBookingDetail,
} from './admin-booking-mappers';
import type {
  AdminBookingsSearchDto,
  AdminBookingStatus,
} from './dto/admin-query.dto';
import type {
  AdminBookingDetailDto,
  AdminBookingEventDto,
  AdminBookingMetricsDto,
  AdminBookingSummaryDto,
  AdminPageDto,
} from './dto/admin-response.dto';

@Injectable()
export class AdminBookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookings: BookingsService,
  ) {}

  async search(
    search: AdminBookingsSearchDto,
    now = new Date(),
  ): Promise<AdminPageDto<AdminBookingSummaryDto>> {
    const { page, pageSize } = search;
    const where = buildBookingWhere(search, now);
    const [rows, total] = await Promise.all([
      this.prisma.booking.findMany({
        where,
        select: ADMIN_BOOKING_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.booking.count({ where }),
    ]);

    return {
      items: rows.map((row) => toAdminBooking(row, now)),
      total,
      page,
      pageSize,
    };
  }

  async metrics(now = new Date()): Promise<AdminBookingMetricsDto> {
    const count = (status: AdminBookingStatus) =>
      this.prisma.booking.count({ where: bookingStatusWhere(status, now) });

    const [upcoming, inProgress, completed, cancelled, latestEvent] =
      await Promise.all([
        count('upcoming'),
        count('in-progress'),
        count('completed'),
        count('cancelled'),
        this.latestEvent(),
      ]);

    return { upcoming, inProgress, completed, cancelled, latestEvent };
  }

  async detail(
    reference: string,
    now = new Date(),
  ): Promise<AdminBookingDetailDto> {
    const row = await this.prisma.booking.findFirst({
      where: { reference, status: { in: VISIBLE_BOOKING_STATUSES } },
      select: ADMIN_BOOKING_DETAIL_SELECT,
    });
    if (!row) throw new NotFoundException(BOOKING_NOT_FOUND_MESSAGE);

    return toAdminBookingDetail(row, now);
  }

  cancel(reference: string, refund: boolean): Promise<void> {
    return this.bookings.cancelAsAdmin(reference, refund);
  }

  /** Cancelling is the last change a booking gets, so its update time is when it was cancelled. */
  private async latestEvent(): Promise<AdminBookingEventDto | null> {
    const [booked, cancelled] = await Promise.all([
      this.prisma.booking.findFirst({
        where: { paidAt: { not: null } },
        orderBy: { paidAt: 'desc' },
        select: { reference: true, paidAt: true },
      }),
      this.prisma.booking.findFirst({
        where: { status: 'CANCELLED' },
        orderBy: { updatedAt: 'desc' },
        select: { reference: true, updatedAt: true },
      }),
    ]);

    if (cancelled && !(booked?.paidAt && booked.paidAt > cancelled.updatedAt)) {
      return {
        bookingId: cancelled.reference,
        kind: 'cancelled',
        at: cancelled.updatedAt.toISOString(),
      };
    }
    return booked?.paidAt
      ? {
          bookingId: booked.reference,
          kind: 'booked',
          at: booked.paidAt.toISOString(),
        }
      : null;
  }
}

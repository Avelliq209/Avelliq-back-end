import { Injectable } from '@nestjs/common';

import type { ServiceCategory } from '../auth/professional-options';
import { VISIBLE_BOOKING_STATUSES } from '../bookings/booking-queries';
import { PrismaService } from '../prisma/prisma.service';
import {
  ACTIVITY_BOOKING_SELECT,
  ACTIVITY_PAYMENT_SELECT,
  ACTIVITY_REVIEW_SELECT,
  ACTIVITY_USER_SELECT,
  bookingActivity,
  latestActivity,
  paymentActivity,
  percentChange,
  reviewActivity,
  userActivity,
} from './admin-overview-mappers';
import { DIRECTORY_ROLES } from './admin-mappers';
import { PAYMENT_STATUS_WHERE } from './admin-payment-mappers';
import type { OverviewPeriod } from './dto/admin-query.dto';
import type {
  AdminActivityDto,
  AdminGrowthPointDto,
  AdminOverviewTotalsDto,
  AdminTopServiceDto,
} from './dto/admin-response.dto';

const DAY_MS = 86_400_000;
/** Mirrors ADMIN_TIME_ZONE in avelliq-client: admin records are always shown in Central Time. */
const ADMIN_TIME_ZONE = 'America/Chicago';
const TOP_SERVICES = 4;
const RECENT_ACTIVITY = 5;

const PERIOD_DAYS: Record<OverviewPeriod, number> = {
  '7-days': 7,
  '30-days': 30,
  '90-days': 90,
  yearly: 365,
};

interface GrowthBuckets {
  count: number;
  /** Buckets start at midnight, or on the first of the month. */
  unit: 'day' | 'month';
  step: string;
  /** How far before the current day or month the last bucket starts, so that it ends with it. */
  lead: string;
}

const GROWTH_BUCKETS: Record<OverviewPeriod, GrowthBuckets> = {
  '7-days': { count: 7, unit: 'day', step: '1 day', lead: '0 days' },
  '30-days': { count: 30, unit: 'day', step: '1 day', lead: '0 days' },
  '90-days': { count: 13, unit: 'day', step: '7 days', lead: '6 days' },
  yearly: { count: 12, unit: 'month', step: '1 month', lead: '0 days' },
};

@Injectable()
export class AdminOverviewService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Users and professionals are all-time totals, and their change is growth since the period began.
   * Bookings and revenue are for the period, compared with the same length of time before it.
   */
  async totals(
    period: OverviewPeriod,
    now = new Date(),
  ): Promise<AdminOverviewTotalsDto> {
    const length = PERIOD_DAYS[period] * DAY_MS;
    const start = new Date(now.getTime() - length);
    const current = { gte: start, lt: now };
    const previous = { gte: new Date(start.getTime() - length), lt: start };

    const [
      users,
      usersBefore,
      professionals,
      professionalsBefore,
      bookings,
      bookingsBefore,
      revenueCents,
      revenueCentsBefore,
    ] = await Promise.all([
      this.prisma.user.count({ where: { role: { in: DIRECTORY_ROLES } } }),
      this.prisma.user.count({
        where: { role: { in: DIRECTORY_ROLES }, createdAt: { lt: start } },
      }),
      this.prisma.user.count({ where: { role: 'PROFESSIONAL' } }),
      this.prisma.user.count({
        where: { role: 'PROFESSIONAL', createdAt: { lt: start } },
      }),
      this.countBookings(current),
      this.countBookings(previous),
      this.sumRevenue(current),
      this.sumRevenue(previous),
    ]);

    return {
      users: { value: users, change: percentChange(users, usersBefore) },
      professionals: {
        value: professionals,
        change: percentChange(professionals, professionalsBefore),
      },
      bookings: {
        value: bookings,
        change: percentChange(bookings, bookingsBefore),
      },
      revenueCents: {
        value: revenueCents,
        change: percentChange(revenueCents, revenueCentsBefore),
      },
    };
  }

  /** The WHERE clauses mirror DIRECTORY_ROLES, VISIBLE_BOOKING_STATUSES and PAYMENT_STATUS_WHERE.paid. */
  growth(
    period: OverviewPeriod,
    now = new Date(),
  ): Promise<AdminGrowthPointDto[]> {
    const { count, unit, step, lead } = GROWTH_BUCKETS[period];

    // width_bucket numbers each row by the bucket it falls in; 0 means before the first one.
    return this.prisma.$queryRaw<AdminGrowthPointDto[]>`
      WITH buckets AS (
        SELECT
          n,
          date_trunc(${unit}, ${now}::timestamptz AT TIME ZONE ${ADMIN_TIME_ZONE})
            - ${lead}::interval
            - (${count}::int - n) * ${step}::interval AS "localStart"
        FROM generate_series(1, ${count}::int) AS n
      ),
      bounds AS (
        SELECT array_agg(
          "localStart" AT TIME ZONE ${ADMIN_TIME_ZONE} AT TIME ZONE 'UTC' ORDER BY n
        ) AS starts
        FROM buckets
      ),
      joined AS (
        SELECT width_bucket("createdAt"::timestamp, starts) AS n, COUNT(*) AS total
        FROM users, bounds
        WHERE role IN ('CLIENT', 'PROFESSIONAL')
        GROUP BY 1
      ),
      booked AS (
        SELECT width_bucket("createdAt"::timestamp, starts) AS n, COUNT(*) AS total
        FROM bookings, bounds
        WHERE status <> 'AWAITING_PAYMENT' AND "createdAt" >= starts[1]
        GROUP BY 1
      ),
      paid AS (
        SELECT width_bucket("paidAt"::timestamp, starts) AS n, SUM("totalCents") AS total
        FROM bookings, bounds
        WHERE "paidAt" >= starts[1] AND "refundedAt" IS NULL
        GROUP BY 1
      )
      SELECT
        to_char(buckets."localStart", 'YYYY-MM-DD') AS start,
        COALESCE((SELECT SUM(total) FROM joined WHERE joined.n <= buckets.n), 0)::int AS users,
        COALESCE(booked.total, 0)::int AS bookings,
        COALESCE(paid.total, 0)::float8 AS "revenueCents"
      FROM buckets
      LEFT JOIN booked USING (n)
      LEFT JOIN paid USING (n)
      ORDER BY n
    `;
  }

  /** The most booked services of all time. Shares are of every booking, so they may not add up to 100. */
  async topServices(): Promise<AdminTopServiceDto[]> {
    const groups = await this.prisma.booking.groupBy({
      by: ['serviceCategory'],
      where: { status: { in: VISIBLE_BOOKING_STATUSES } },
      _count: { _all: true },
    });
    const total = groups.reduce((sum, { _count }) => sum + _count._all, 0);

    return groups
      .map(({ serviceCategory, _count }) => ({
        service: serviceCategory as ServiceCategory,
        bookings: _count._all,
        share: Math.round((_count._all / total) * 100),
      }))
      .sort(
        (a, b) => b.bookings - a.bookings || a.service.localeCompare(b.service),
      )
      .slice(0, TOP_SERVICES);
  }

  /** Any one source could hold all of the latest events, so each is asked for a full list. */
  async activity(now = new Date()): Promise<AdminActivityDto[]> {
    const [bookings, payments, users, reviews] = await Promise.all([
      this.prisma.booking.findMany({
        where: { status: { in: VISIBLE_BOOKING_STATUSES } },
        orderBy: { createdAt: 'desc' },
        take: RECENT_ACTIVITY,
        select: ACTIVITY_BOOKING_SELECT,
      }),
      this.prisma.booking.findMany({
        where: { paidAt: { not: null } },
        orderBy: { paidAt: 'desc' },
        take: RECENT_ACTIVITY,
        select: ACTIVITY_PAYMENT_SELECT,
      }),
      this.prisma.user.findMany({
        where: { role: { in: DIRECTORY_ROLES } },
        orderBy: { createdAt: 'desc' },
        take: RECENT_ACTIVITY,
        select: ACTIVITY_USER_SELECT,
      }),
      this.prisma.review.findMany({
        orderBy: { createdAt: 'desc' },
        take: RECENT_ACTIVITY,
        select: ACTIVITY_REVIEW_SELECT,
      }),
    ]);

    return latestActivity(
      [
        ...bookings.map((row) => bookingActivity(row, now)),
        ...payments.flatMap(paymentActivity),
        ...users.map(userActivity),
        ...reviews.map(reviewActivity),
      ],
      RECENT_ACTIVITY,
    );
  }

  private countBookings(createdAt: { gte: Date; lt: Date }): Promise<number> {
    return this.prisma.booking.count({
      where: { status: { in: VISIBLE_BOOKING_STATUSES }, createdAt },
    });
  }

  private async sumRevenue(paidAt: { gte: Date; lt: Date }): Promise<number> {
    const { _sum } = await this.prisma.booking.aggregate({
      where: { ...PAYMENT_STATUS_WHERE.paid, paidAt },
      _sum: { totalCents: true },
    });
    return _sum.totalCents ?? 0;
  }
}

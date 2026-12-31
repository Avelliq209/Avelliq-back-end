import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { ADMIN_TIME_ZONE } from './admin-mappers';
import {
  REPORT_BUCKET_DAYS,
  REPORT_BUCKETS,
  REPORT_DAYS,
  type ReportBookingRow,
  type ReportRatingRow,
  shiftDay,
  toReport,
} from './admin-report-mappers';
import type { AdminReportDto } from './dto/admin-response.dto';

@Injectable()
export class AdminReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The 30 days up to and including `end` (a Central Time day), and the 30 days before them.
   * Bookings belong to the day they were made and are counted by where they stand now.
   */
  async report(end: string, now = new Date()): Promise<AdminReportDto> {
    const first = shiftDay(end, 1 - 2 * REPORT_DAYS);
    const [bookings, ratings] = await Promise.all([
      this.bookingRows(first, now),
      this.ratingRows(first),
    ]);
    return toReport(end, bookings, ratings);
  }

  /** Mirrors VISIBLE_BOOKING_STATUSES, and bookingStatus in admin-booking-mappers.ts. */
  private bookingRows(first: string, now: Date): Promise<ReportBookingRow[]> {
    // One more bound than there are buckets: the last one is where the report ends.
    return this.prisma.$queryRaw<ReportBookingRow[]>`
      WITH bounds AS (
        SELECT array_agg(
          (${first}::date + n * ${REPORT_BUCKET_DAYS}::int)::timestamp
            AT TIME ZONE ${ADMIN_TIME_ZONE} AT TIME ZONE 'UTC' ORDER BY n
        ) AS starts
        FROM generate_series(0, ${2 * REPORT_BUCKETS}::int) AS n
      )
      SELECT
        width_bucket("createdAt"::timestamp, starts) AS bucket,
        "serviceCategory" AS service,
        CASE
          WHEN status = 'CANCELLED' THEN 'cancelled'
          WHEN status = 'COMPLETED' OR "endsAt" <= ${now}::timestamptz AT TIME ZONE 'UTC'
            THEN 'completed'
          WHEN "startsAt" <= ${now}::timestamptz AT TIME ZONE 'UTC' THEN 'in-progress'
          ELSE 'upcoming'
        END AS status,
        COUNT(*)::int AS bookings,
        COALESCE(SUM("totalCents") FILTER (WHERE "paidAt" IS NOT NULL), 0)::float8 AS "grossCents"
      FROM bookings, bounds
      WHERE status <> 'AWAITING_PAYMENT'
        AND "createdAt" >= starts[1]
        AND "createdAt" < starts[array_length(starts, 1)]
      GROUP BY 1, 2, 3
    `;
  }

  /** Mirrors VISIBLE_REVIEW_WHERE: hidden reviews don't count. Reviews belong to the day they were left. */
  private ratingRows(first: string): Promise<ReportRatingRow[]> {
    return this.prisma.$queryRaw<ReportRatingRow[]>`
      WITH days AS (
        SELECT
          rating,
          ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${ADMIN_TIME_ZONE})::date
            - ${first}::date AS day
        FROM reviews
        WHERE status <> 'HIDDEN'
      )
      SELECT day >= ${REPORT_DAYS}::int AS "isCurrent", AVG(rating)::float8 AS average
      FROM days
      WHERE day >= 0 AND day < ${2 * REPORT_DAYS}::int
      GROUP BY 1
    `;
  }
}

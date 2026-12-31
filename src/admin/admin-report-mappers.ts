import type { ServiceCategory } from '../auth/professional-options';
import type { AdminBookingStatus } from './dto/admin-query.dto';
import type { AdminReportPeriodDto } from './dto/admin-response.dto';

export const REPORT_BUCKETS = 5;
export const REPORT_BUCKET_DAYS = 6;
export const REPORT_DAYS = REPORT_BUCKETS * REPORT_BUCKET_DAYS;

const DAY_MS = 86_400_000;

/** Bookings that share a time bucket, service and status. */
export interface ReportBookingRow {
  /** 1 to REPORT_BUCKETS is the prior period; the reported period follows on from it. */
  bucket: number;
  service: ServiceCategory;
  status: AdminBookingStatus;
  bookings: number;
  grossCents: number;
}

export interface ReportRatingRow {
  isCurrent: boolean;
  average: number;
}

/** Calendar days have no time zone, so UTC arithmetic is exact. */
export const shiftDay = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);

const sum = (values: number[]) =>
  values.reduce((total, value) => total + value, 0);

function toPeriod(
  end: string,
  rows: ReportBookingRow[],
  averageRating: number | null,
): AdminReportPeriodDto {
  const countWhere = (matches: (row: ReportBookingRow) => boolean) =>
    sum(rows.filter(matches).map(({ bookings }) => bookings));
  const withStatus = (status: AdminBookingStatus) =>
    countWhere((row) => row.status === status);
  const services = [...new Set(rows.map(({ service }) => service))].sort();

  return {
    start: shiftDay(end, 1 - REPORT_DAYS),
    end,
    bookingVolume: Array.from({ length: REPORT_BUCKETS }, (_, index) =>
      countWhere(({ bucket }) => bucket === index + 1),
    ),
    outcomes: {
      completed: withStatus('completed'),
      upcoming: withStatus('upcoming'),
      'in-progress': withStatus('in-progress'),
      cancelled: withStatus('cancelled'),
    },
    services: services.map((service) => ({
      service,
      bookings: countWhere((row) => row.service === service),
      grossCents: sum(
        rows
          .filter((row) => row.service === service)
          .map(({ grossCents }) => grossCents),
      ),
    })),
    averageRating,
  };
}

export function toReport(
  end: string,
  bookings: ReportBookingRow[],
  ratings: ReportRatingRow[],
) {
  const ratingFor = (isCurrent: boolean) =>
    ratings.find((row) => row.isCurrent === isCurrent)?.average ?? null;

  return {
    current: toPeriod(
      end,
      bookings
        .filter(({ bucket }) => bucket > REPORT_BUCKETS)
        .map((row) => ({ ...row, bucket: row.bucket - REPORT_BUCKETS })),
      ratingFor(true),
    ),
    prior: toPeriod(
      shiftDay(end, -REPORT_DAYS),
      bookings.filter(({ bucket }) => bucket <= REPORT_BUCKETS),
      ratingFor(false),
    ),
  };
}

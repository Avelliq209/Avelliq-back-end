import { Injectable } from '@nestjs/common';

import type { Prisma } from '../generated/prisma/client';
import type { BookingStatus } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import type {
  EarningsDto,
  EarningsTransactionDto,
  MonthlyEarningsDto,
  UpcomingEarningsDto,
} from './dto/earnings.dto';

const CENTS_PER_DOLLAR = 100;
const RECENT_TRANSACTIONS = 8;
/** The client's email is never shown to professionals. */
const CLIENT_NAME_FALLBACK = 'Client';

/**
 * Any payment that was not refunded is earned. That includes late cancellations, where the client
 * gets nothing back. Mirrored by the SQL in getMonths.
 */
const earningBookingsWhere = (professionalId: string) =>
  ({
    professionalId,
    paidAt: { not: null },
    refundedAt: null,
  }) satisfies Prisma.BookingWhereInput;

const transactionStatus = (
  {
    status,
    endsAt,
    paidOutAt,
  }: { status: BookingStatus; endsAt: Date; paidOutAt: Date | null },
  now: Date,
): EarningsTransactionDto['status'] => {
  if (paidOutAt) return 'paid-out';
  if (status === 'CANCELLED') return 'cancelled';
  return endsAt <= now ? 'completed' : 'upcoming';
};

const toDollars = (cents: number) => cents / CENTS_PER_DOLLAR;

@Injectable()
export class EarningsService {
  constructor(private readonly prisma: PrismaService) {}

  async getEarnings(
    professionalId: string,
    timeZone: string,
    now = new Date(),
  ): Promise<EarningsDto> {
    const [months, upcoming, transactions] = await Promise.all([
      this.getMonths(professionalId, timeZone, now),
      this.getUpcoming(professionalId, now),
      this.getTransactions(professionalId, now),
    ]);
    return { months, upcoming, transactions };
  }

  private getMonths(
    professionalId: string,
    timeZone: string,
    now: Date,
  ): Promise<MonthlyEarningsDto[]> {
    return this.prisma.$queryRaw<MonthlyEarningsDto[]>`
      WITH earned AS (
        SELECT
          "startsAt",
          "endsAt",
          "careAmountCents",
          status = 'CANCELLED' AS "isCancelled",
          "endsAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone} AS "localEnd"
        FROM bookings
        WHERE "professionalId" = ${professionalId}::uuid
          AND "paidAt" IS NOT NULL
          AND "refundedAt" IS NULL
          AND (status = 'CANCELLED' OR "endsAt" AT TIME ZONE 'UTC' <= ${now}::timestamptz)
      )
      SELECT
        to_char("localEnd", 'YYYY-MM') AS month,
        SUM("careAmountCents")::float8 / 100 AS amount,
        COALESCE(SUM("careAmountCents") FILTER (WHERE "isCancelled"), 0)::float8 / 100 AS "lateCancellationAmount",
        COALESCE(SUM(EXTRACT(EPOCH FROM "endsAt" - "startsAt")) FILTER (WHERE NOT "isCancelled"), 0)::float8 / 3600 AS hours,
        COUNT(*) FILTER (WHERE NOT "isCancelled")::int AS bookings
      FROM earned
      WHERE "localEnd" >= date_trunc('year', ${now}::timestamptz AT TIME ZONE ${timeZone}) - INTERVAL '1 year'
      GROUP BY 1
      ORDER BY 1
    `;
  }

  private async getUpcoming(
    professionalId: string,
    now: Date,
  ): Promise<UpcomingEarningsDto> {
    const { _sum, _count, _min } = await this.prisma.booking.aggregate({
      where: {
        ...earningBookingsWhere(professionalId),
        status: { not: 'CANCELLED' },
        endsAt: { gt: now },
      },
      _sum: { careAmountCents: true },
      _count: true,
      _min: { startsAt: true },
    });
    return {
      amount: toDollars(_sum.careAmountCents ?? 0),
      bookings: _count,
      nextStartsAt: _min.startsAt?.toISOString() ?? null,
    };
  }

  private async getTransactions(
    professionalId: string,
    now: Date,
  ): Promise<EarningsTransactionDto[]> {
    const bookings = await this.prisma.booking.findMany({
      where: earningBookingsWhere(professionalId),
      orderBy: [{ paidAt: 'desc' }, { id: 'desc' }],
      take: RECENT_TRANSACTIONS,
      select: {
        reference: true,
        status: true,
        paidAt: true,
        endsAt: true,
        paidOutAt: true,
        serviceCategory: true,
        careAmountCents: true,
        client: {
          select: { clientProfile: { select: { fullName: true } } },
        },
      },
    });

    return bookings.map((booking) => ({
      id: booking.reference,
      paidAt: booking.paidAt!.toISOString(),
      serviceCategory: booking.serviceCategory,
      clientName:
        booking.client.clientProfile?.fullName ?? CLIENT_NAME_FALLBACK,
      amount: toDollars(booking.careAmountCents),
      status: transactionStatus(booking, now),
    }));
  }
}

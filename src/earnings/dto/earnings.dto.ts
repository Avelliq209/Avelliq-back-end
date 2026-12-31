/** All amounts are US dollars for the care; the client's service fee is left out. */
export class MonthlyEarningsDto {
  /** e.g. "2026-12". */
  month: string;
  amount: number;
  /** The part of `amount` from late cancellations, which add no hours or bookings. */
  lateCancellationAmount: number;
  hours: number;
  bookings: number;
}

export class UpcomingEarningsDto {
  amount: number;
  bookings: number;
  nextStartsAt: string | null;
}

export class EarningsTransactionDto {
  /** The booking reference; the database id is never exposed. */
  id: string;
  paidAt: string;
  serviceCategory: string;
  clientName: string;
  amount: number;
  /**
   * Upcoming until the care has ended; cancelled means a late cancellation, which is still earned.
   * Either becomes paid-out once the money is sent.
   */
  status: 'completed' | 'upcoming' | 'cancelled' | 'paid-out';
}

export class EarningsDto {
  /** This year and last year by the month the care was booked to end; months without earnings are left out. */
  months: MonthlyEarningsDto[];
  /** Paid bookings whose care has not ended yet. */
  upcoming: UpcomingEarningsDto;
  /** The latest payments, newest first. */
  transactions: EarningsTransactionDto[];
}

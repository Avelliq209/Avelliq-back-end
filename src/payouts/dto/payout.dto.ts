/**
 * Where the professional stands with Stripe:
 * not-started: no bank details yet; incomplete: Stripe needs something from them;
 * in-review: Stripe is checking their details; ready: payouts are sent; rejected: Stripe turned them down.
 */
export type PayoutAccountStatus =
  'not-started' | 'incomplete' | 'in-review' | 'ready' | 'rejected';

export interface PayoutAccountDto {
  status: PayoutAccountStatus;
  /** US dollars earned from finished care and not paid out yet. */
  awaitingPayout: number;
}

export interface PayoutPageDto {
  /** A Stripe page that works once and only for this professional. */
  url: string;
}

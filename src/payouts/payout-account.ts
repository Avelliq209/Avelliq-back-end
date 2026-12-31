import type Stripe from 'stripe';

import type { PayoutAccountStatus } from './dto/payout.dto';

const DUE = ['currently_due', 'past_due'];
const REFUSED = ['rejected', 'unsupported'];

export function payoutAccountStatus({
  configuration,
  requirements,
}: Pick<
  Stripe.V2.Core.Account,
  'configuration' | 'requirements'
>): PayoutAccountStatus {
  const balance = configuration?.recipient?.capabilities?.stripe_balance;
  const transfers = balance?.stripe_transfers?.status;
  // Without working bank payouts, a transfer would only get stuck in their Stripe balance.
  const payouts = balance?.payouts?.status ?? transfers;

  if (transfers === 'active' && payouts === 'active') return 'ready';
  if ([transfers, payouts].some((status) => REFUSED.includes(status ?? ''))) {
    return 'rejected';
  }

  const needsAnswers = requirements?.entries?.some(
    ({ awaiting_action_from, minimum_deadline }) =>
      awaiting_action_from === 'user' && DUE.includes(minimum_deadline.status),
  );
  return needsAnswers ? 'incomplete' : 'in-review';
}

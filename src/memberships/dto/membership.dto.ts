import { IsIn } from 'class-validator';

import { MembershipPlan } from '../../generated/prisma/enums';

export class ChangePlanDto {
  @IsIn(Object.values(MembershipPlan))
  plan: MembershipPlan;
}

/** A Stripe page to send the professional to. */
export class StripePageDto {
  url: string;
}

export class SubscriptionDto {
  /** Ending subscriptions were cancelled but stay paid until `periodEndsAt`. */
  status: 'active' | 'past-due' | 'ending';
  /** When the next payment is due, or the membership ends. */
  periodEndsAt: string;
  /** A cheaper plan takes over at `periodEndsAt`. */
  hasScheduledChange: boolean;
  paymentMethod: { brand: string; last4: string; expiry: string } | null;
}

export class MembershipDto {
  plan: MembershipPlan;
  /** Null on the Free plan. */
  subscription: SubscriptionDto | null;
}

export class MembershipPaymentDto {
  /** The invoice number. */
  id: string;
  paidAt: string;
  plan: MembershipPlan;
  /** US dollars. */
  amount: number;
  receiptUrl: string | null;
}

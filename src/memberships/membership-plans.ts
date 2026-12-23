import type { MembershipPlan } from '../generated/prisma/enums';

export type PaidPlan = Exclude<MembershipPlan, 'FREE'>;

/**
 * Whole US dollars a month. Mirrored in avelliq-client
 * features/professional-dashboard/data/membership-plans.ts. Changing a price creates a new Stripe
 * price; existing members keep the one they signed up for.
 */
export const PAID_PLANS: Record<
  PaidPlan,
  { name: string; monthlyPrice: number; productId: string }
> = {
  STANDARD: {
    name: 'Avelliq Standard membership',
    monthlyPrice: 79,
    productId: 'avelliq_membership_standard',
  },
  PREMIUM: {
    name: 'Avelliq Premium membership',
    monthlyPrice: 199,
    productId: 'avelliq_membership_premium',
  },
};

export const PAID_PLAN_KEYS = Object.keys(PAID_PLANS) as PaidPlan[];

export const planForProduct = (productId: string | undefined) =>
  PAID_PLAN_KEYS.find((plan) => PAID_PLANS[plan].productId === productId);

/** Care requests a professional on the Free plan can apply to in a calendar month (UTC). */
export const FREE_APPLICATIONS_PER_MONTH = 5;

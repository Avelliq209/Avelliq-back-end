import { Injectable } from '@nestjs/common';
import Stripe from 'stripe';

import { StripeService } from '../payments/stripe.service';
import { PAID_PLAN_KEYS, PAID_PLANS, type PaidPlan } from './membership-plans';

/** Creates the plans and billing page settings in Stripe on first use, so nothing is set up by hand. */
@Injectable()
export class MembershipCatalogService {
  private readonly priceIds = new Map<PaidPlan, string>();
  private portalConfigurationId?: string;

  constructor(private readonly stripe: StripeService) {}

  async getPriceId(plan: PaidPlan): Promise<string> {
    const known = this.priceIds.get(plan);
    if (known) return known;

    const { name, monthlyPrice, productId } = PAID_PLANS[plan];
    const { prices, products } = this.stripe.client;
    const lookupKey = `${productId}_monthly_${monthlyPrice}`;

    let price = (await prices.list({ lookup_keys: [lookupKey], active: true }))
      .data[0];
    if (!price) {
      try {
        await products.create({ id: productId, name });
      } catch (error) {
        const exists =
          error instanceof Stripe.errors.StripeError &&
          error.code === 'resource_already_exists';
        if (!exists) throw error;
      }
      price = await prices.create(
        {
          product: productId,
          currency: 'usd',
          unit_amount: monthlyPrice * 100,
          recurring: { interval: 'month' },
          lookup_key: lookupKey,
        },
        { idempotencyKey: lookupKey },
      );
    }

    this.priceIds.set(plan, price.id);
    return price.id;
  }

  /** Upgrades are charged pro rata at once; downgrades and cancellations wait for the period's end. */
  async getPortalConfigurationId(): Promise<string> {
    if (this.portalConfigurationId) return this.portalConfigurationId;

    const { configurations } = this.stripe.client.billingPortal;
    const products = await Promise.all(
      PAID_PLAN_KEYS.map(async (plan) => ({
        product: PAID_PLANS[plan].productId,
        prices: [await this.getPriceId(plan)],
      })),
    );
    const key = products.flatMap(({ prices }) => prices).join(',');

    const { data } = await configurations.list({ active: true, limit: 100 });
    const configuration =
      data.find(({ metadata }) => metadata?.membershipPrices === key) ??
      (await configurations.create({
        metadata: { membershipPrices: key },
        features: {
          invoice_history: { enabled: true },
          payment_method_update: { enabled: true },
          subscription_cancel: { enabled: true, mode: 'at_period_end' },
          subscription_update: {
            enabled: true,
            default_allowed_updates: ['price'],
            products,
            proration_behavior: 'always_invoice',
            schedule_at_period_end: {
              conditions: [{ type: 'decreasing_item_amount' }],
            },
          },
        },
      }));

    this.portalConfigurationId = configuration.id;
    return configuration.id;
  }
}

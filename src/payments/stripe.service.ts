import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';

import type { EnvironmentVariables } from '../config/environment';

const NOT_CONFIGURED_MESSAGE = 'Payments are not set up yet.';

@Injectable()
export class StripeService {
  private readonly stripe: Stripe | null;
  private readonly webhookSecret: string | null;

  constructor(config: ConfigService<EnvironmentVariables, true>) {
    const secretKey = config.get('STRIPE_SECRET_KEY', { infer: true });
    this.stripe = secretKey ? new Stripe(secretKey) : null;
    this.webhookSecret =
      config.get('STRIPE_WEBHOOK_SECRET', { infer: true }) || null;
  }

  get isConfigured(): boolean {
    return this.stripe !== null;
  }

  get client(): Stripe {
    if (!this.stripe)
      throw new ServiceUnavailableException(NOT_CONFIGURED_MESSAGE);
    return this.stripe;
  }

  /** Verifies the signature Stripe puts on every webhook delivery. */
  constructWebhookEvent(rawBody: Buffer, signature: string): Stripe.Event {
    if (!this.webhookSecret) {
      throw new ServiceUnavailableException(NOT_CONFIGURED_MESSAGE);
    }
    return this.client.webhooks.constructEvent(
      rawBody,
      signature,
      this.webhookSecret,
    );
  }
}

import {
  BadRequestException,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  type RawBodyRequest,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import type Stripe from 'stripe';

import { BookingsService } from '../bookings/bookings.service';
import { Public } from '../common/decorators/public.decorator';
import { MembershipsService } from '../memberships/memberships.service';
import { StripeService } from './stripe.service';

@Controller('payments/stripe')
export class StripeWebhookController {
  constructor(
    private readonly stripe: StripeService,
    private readonly bookings: BookingsService,
    private readonly memberships: MembershipsService,
  ) {}

  @Public()
  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  async handleWebhook(
    @Req() request: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string | undefined,
  ): Promise<{ received: true }> {
    if (!request.rawBody || !signature) {
      throw new BadRequestException('Missing Stripe signature.');
    }

    let event: Stripe.Event;
    try {
      event = this.stripe.constructWebhookEvent(request.rawBody, signature);
    } catch {
      throw new BadRequestException('Invalid Stripe signature.');
    }

    await this.bookings.handleStripeEvent(event);
    await this.memberships.handleStripeEvent(event);
    return { received: true };
  }
}

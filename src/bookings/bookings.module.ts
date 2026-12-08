import { Module } from '@nestjs/common';

import { StripeWebhookController } from '../payments/stripe-webhook.controller';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';

@Module({
  controllers: [BookingsController, StripeWebhookController],
  providers: [BookingsService],
})
export class BookingsModule {}

import { Module } from '@nestjs/common';

import { NotificationsModule } from '../notifications/notifications.module';

import { StripeWebhookController } from '../payments/stripe-webhook.controller';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';

@Module({
  imports: [NotificationsModule],
  controllers: [BookingsController, StripeWebhookController],
  providers: [BookingsService],
})
export class BookingsModule {}

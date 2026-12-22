import { Module } from '@nestjs/common';

import { NotificationsModule } from '../notifications/notifications.module';

import { StripeWebhookController } from '../payments/stripe-webhook.controller';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { ProfessionalBookingsController } from './professional-bookings.controller';
import { ProfessionalBookingsService } from './professional-bookings.service';

@Module({
  imports: [NotificationsModule],
  controllers: [
    BookingsController,
    ProfessionalBookingsController,
    StripeWebhookController,
  ],
  providers: [BookingsService, ProfessionalBookingsService],
  exports: [BookingsService],
})
export class BookingsModule {}

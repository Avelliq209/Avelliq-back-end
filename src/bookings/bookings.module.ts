import { Module } from '@nestjs/common';

import { MembershipsModule } from '../memberships/memberships.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { StripeWebhookController } from '../payments/stripe-webhook.controller';
import { BookingReceiptsService } from './booking-receipts.service';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { ProfessionalBookingsController } from './professional-bookings.controller';
import { ProfessionalBookingsService } from './professional-bookings.service';

@Module({
  imports: [MembershipsModule, NotificationsModule],
  controllers: [
    BookingsController,
    ProfessionalBookingsController,
    StripeWebhookController,
  ],
  providers: [
    BookingReceiptsService,
    BookingsService,
    ProfessionalBookingsService,
  ],
  exports: [BookingsService],
})
export class BookingsModule {}

import { Module } from '@nestjs/common';

import { NotificationsModule } from '../notifications/notifications.module';
import { AdminBookingsService } from './admin-bookings.service';
import { AdminController } from './admin.controller';
import { AdminOverviewService } from './admin-overview.service';
import { AdminPaymentsService } from './admin-payments.service';
import { AdminProfessionalsService } from './admin-professionals.service';
import { AdminReviewsService } from './admin-reviews.service';
import { AdminUsersService } from './admin-users.service';

@Module({
  imports: [NotificationsModule],
  controllers: [AdminController],
  providers: [
    AdminOverviewService,
    AdminUsersService,
    AdminProfessionalsService,
    AdminBookingsService,
    AdminPaymentsService,
    AdminReviewsService,
  ],
})
export class AdminModule {}

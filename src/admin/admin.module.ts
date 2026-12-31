import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { BookingsModule } from '../bookings/bookings.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AdminBookingsService } from './admin-bookings.service';
import { AdminController } from './admin.controller';
import { AdminOverviewService } from './admin-overview.service';
import { AdminPaymentsService } from './admin-payments.service';
import { AdminProfessionalsService } from './admin-professionals.service';
import { AdminReportsService } from './admin-reports.service';
import { AdminReviewsService } from './admin-reviews.service';
import { AdminUsersService } from './admin-users.service';

@Module({
  imports: [AuthModule, BookingsModule, NotificationsModule],
  controllers: [AdminController],
  providers: [
    AdminOverviewService,
    AdminUsersService,
    AdminProfessionalsService,
    AdminBookingsService,
    AdminPaymentsService,
    AdminReviewsService,
    AdminReportsService,
  ],
})
export class AdminModule {}

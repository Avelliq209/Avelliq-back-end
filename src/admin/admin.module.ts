import { Module } from '@nestjs/common';

import { AdminBookingsService } from './admin-bookings.service';
import { AdminController } from './admin.controller';
import { AdminPaymentsService } from './admin-payments.service';
import { AdminProfessionalsService } from './admin-professionals.service';
import { AdminReviewsService } from './admin-reviews.service';
import { AdminUsersService } from './admin-users.service';

@Module({
  controllers: [AdminController],
  providers: [
    AdminUsersService,
    AdminProfessionalsService,
    AdminBookingsService,
    AdminPaymentsService,
    AdminReviewsService,
  ],
})
export class AdminModule {}

import { Module } from '@nestjs/common';

import { BookingsModule } from '../bookings/bookings.module';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  ProfessionalReviewsController,
  ReviewsController,
} from './reviews.controller';
import { ReviewsService } from './reviews.service';

@Module({
  imports: [BookingsModule, NotificationsModule],
  controllers: [ReviewsController, ProfessionalReviewsController],
  providers: [ReviewsService],
})
export class ReviewsModule {}

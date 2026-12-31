import { Module } from '@nestjs/common';

import { NotificationsModule } from '../notifications/notifications.module';
import { PayoutsController } from './payouts.controller';
import { PayoutsScheduler } from './payouts.scheduler';
import { PayoutsService } from './payouts.service';

@Module({
  imports: [NotificationsModule],
  controllers: [PayoutsController],
  providers: [PayoutsScheduler, PayoutsService],
})
export class PayoutsModule {}

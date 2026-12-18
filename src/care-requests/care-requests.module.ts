import { Module } from '@nestjs/common';

import { NotificationsModule } from '../notifications/notifications.module';
import {
  CareRequestsController,
  ProfessionalCareRequestsController,
} from './care-requests.controller';
import { CareRequestsService } from './care-requests.service';
import { ProfessionalCareRequestsService } from './professional-care-requests.service';

@Module({
  imports: [NotificationsModule],
  controllers: [CareRequestsController, ProfessionalCareRequestsController],
  providers: [CareRequestsService, ProfessionalCareRequestsService],
})
export class CareRequestsModule {}

import { Module } from '@nestjs/common';

import { NotificationsModule } from '../notifications/notifications.module';

import { ProfessionalsController } from './professionals.controller';
import { ProfessionalsService } from './professionals.service';

@Module({
  imports: [NotificationsModule],
  controllers: [ProfessionalsController],
  providers: [ProfessionalsService],
})
export class ProfessionalsModule {}

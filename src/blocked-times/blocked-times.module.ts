import { Module } from '@nestjs/common';

import {
  BlockedTimesController,
  UnavailableTimesController,
} from './blocked-times.controller';
import { BlockedTimesService } from './blocked-times.service';

@Module({
  controllers: [BlockedTimesController, UnavailableTimesController],
  providers: [BlockedTimesService],
})
export class BlockedTimesModule {}

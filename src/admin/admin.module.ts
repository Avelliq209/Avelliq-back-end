import { Module } from '@nestjs/common';

import { AdminController } from './admin.controller';
import { AdminProfessionalsService } from './admin-professionals.service';
import { AdminUsersService } from './admin-users.service';

@Module({
  controllers: [AdminController],
  providers: [AdminUsersService, AdminProfessionalsService],
})
export class AdminModule {}

import { Module } from '@nestjs/common';

import { MembershipCatalogService } from './membership-catalog.service';
import { MembershipsController } from './memberships.controller';
import { MembershipsService } from './memberships.service';

@Module({
  controllers: [MembershipsController],
  providers: [MembershipCatalogService, MembershipsService],
  exports: [MembershipsService],
})
export class MembershipsModule {}

import { Controller, Get, Query } from '@nestjs/common';

import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { EarningsDto } from './dto/earnings.dto';
import { EarningsQueryDto } from './dto/earnings-query.dto';
import { EarningsService } from './earnings.service';

@Roles('PROFESSIONAL')
@Controller('professional/earnings')
export class EarningsController {
  constructor(private readonly earnings: EarningsService) {}

  @Get()
  getEarnings(
    @CurrentUser() user: AuthenticatedUser,
    @Query() { timeZone }: EarningsQueryDto,
  ): Promise<EarningsDto> {
    return this.earnings.getEarnings(user.id, timeZone);
  }
}

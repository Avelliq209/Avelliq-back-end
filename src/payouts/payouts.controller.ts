import { Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';

import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { PayoutAccountDto, PayoutPageDto } from './dto/payout.dto';
import { PayoutsService } from './payouts.service';

@Roles('PROFESSIONAL')
@Controller('professional/payouts')
export class PayoutsController {
  constructor(private readonly payouts: PayoutsService) {}

  @Get('account')
  getAccount(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PayoutAccountDto> {
    return this.payouts.getAccount(user.id);
  }

  @Post('setup')
  @HttpCode(HttpStatus.OK)
  openSetupPage(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PayoutPageDto> {
    return this.payouts.openSetupPage(user.id);
  }

  @Post('dashboard')
  @HttpCode(HttpStatus.OK)
  openDashboard(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PayoutPageDto> {
    return this.payouts.openDashboard(user.id);
  }
}

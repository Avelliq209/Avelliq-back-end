import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';

import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import {
  ChangePlanDto,
  type MembershipDto,
  type MembershipPaymentDto,
  type StripePageDto,
} from './dto/membership.dto';
import { MembershipsService } from './memberships.service';

@Roles('PROFESSIONAL')
@Controller('professional/membership')
export class MembershipsController {
  constructor(private readonly memberships: MembershipsService) {}

  @Get()
  get(@CurrentUser() user: AuthenticatedUser): Promise<MembershipDto> {
    return this.memberships.getMembership(user.id);
  }

  @Get('payments')
  listPayments(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<MembershipPaymentDto[]> {
    return this.memberships.listPayments(user.id);
  }

  @Post('plan')
  @HttpCode(HttpStatus.OK)
  changePlan(
    @CurrentUser() user: AuthenticatedUser,
    @Body() { plan }: ChangePlanDto,
  ): Promise<StripePageDto> {
    return this.memberships.changePlan(user.id, plan);
  }

  @Post('billing')
  @HttpCode(HttpStatus.OK)
  openBillingPage(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<StripePageDto> {
    return this.memberships.openBillingPage(user.id);
  }
}

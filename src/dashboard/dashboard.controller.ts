import { Controller, Get } from '@nestjs/common';

import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { DashboardService } from './dashboard.service';
import type {
  DashboardHeaderDto,
  DashboardOverviewDto,
} from './dto/dashboard-response.dto';

/** The header is shared by every dashboard; the overview is the client's. */
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('header')
  getHeader(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<DashboardHeaderDto> {
    return this.dashboard.getHeader(user.id);
  }

  @Roles('CLIENT')
  @Get('overview')
  getOverview(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<DashboardOverviewDto> {
    return this.dashboard.getOverview(user.id);
  }
}

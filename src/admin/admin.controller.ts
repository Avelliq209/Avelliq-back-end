import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';

import { Roles } from '../common/decorators/roles.decorator';
import { AdminProfessionalsService } from './admin-professionals.service';
import { AdminUsersService } from './admin-users.service';
import {
  AdminProfessionalsQueryDto,
  AdminUsersQueryDto,
} from './dto/admin-query.dto';
import type {
  AdminPageDto,
  AdminProfessionalDetailDto,
  AdminProfessionalMetricsDto,
  AdminProfessionalSummaryDto,
  AdminUserDetailDto,
  AdminUserMetricsDto,
  AdminUserSummaryDto,
} from './dto/admin-response.dto';

const idPipe = new ParseUUIDPipe({ version: '4' });

@Roles('ADMIN')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly users: AdminUsersService,
    private readonly professionals: AdminProfessionalsService,
  ) {}

  @Get('users')
  listUsers(
    @Query() query: AdminUsersQueryDto,
  ): Promise<AdminPageDto<AdminUserSummaryDto>> {
    return this.users.list(query);
  }

  @Get('users/metrics')
  userMetrics(): Promise<AdminUserMetricsDto> {
    return this.users.metrics();
  }

  @Get('users/:id')
  userDetail(@Param('id', idPipe) id: string): Promise<AdminUserDetailDto> {
    return this.users.detail(id);
  }

  @Get('professionals')
  listProfessionals(
    @Query() query: AdminProfessionalsQueryDto,
  ): Promise<AdminPageDto<AdminProfessionalSummaryDto>> {
    return this.professionals.list(query);
  }

  @Get('professionals/metrics')
  professionalMetrics(): Promise<AdminProfessionalMetricsDto> {
    return this.professionals.metrics();
  }

  @Get('professionals/:id')
  professionalDetail(
    @Param('id', idPipe) id: string,
  ): Promise<AdminProfessionalDetailDto> {
    return this.professionals.detail(id);
  }
}

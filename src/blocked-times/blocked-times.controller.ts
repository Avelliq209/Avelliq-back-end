import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';

import { ScheduleQueryDto } from '../bookings/dto/schedule-query.dto';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { BlockedTimesService } from './blocked-times.service';
import type {
  BlockedTimeDto,
  UnavailableTimeDto,
} from './dto/blocked-time.dto';
import { CreateBlockedTimeDto } from './dto/create-blocked-time.dto';

@Roles('PROFESSIONAL')
@Controller('professional/blocked-times')
export class BlockedTimesController {
  constructor(private readonly blockedTimes: BlockedTimesService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() { from, to }: ScheduleQueryDto,
  ): Promise<BlockedTimeDto[]> {
    return this.blockedTimes.list(user.id, from, to);
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateBlockedTimeDto,
  ): Promise<BlockedTimeDto> {
    return this.blockedTimes.create(user.id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.blockedTimes.remove(user.id, id);
  }
}

@Roles('CLIENT')
@Controller('professionals/:professionalId/unavailable-times')
export class UnavailableTimesController {
  constructor(private readonly blockedTimes: BlockedTimesService) {}

  @Get()
  list(
    @Param('professionalId', ParseUUIDPipe) professionalId: string,
    @Query() { from, to }: ScheduleQueryDto,
  ): Promise<UnavailableTimeDto[]> {
    return this.blockedTimes.listForClients(professionalId, from, to);
  }
}

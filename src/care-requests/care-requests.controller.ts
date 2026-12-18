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
  Put,
  Query,
} from '@nestjs/common';

import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CareRequestsService } from './care-requests.service';
import { ApplyCareRequestDto } from './dto/apply-care-request.dto';
import type {
  CareRequestPageDto,
  ClientCareRequestDetailDto,
  ClientCareRequestDto,
  ProfessionalCareRequestDto,
  ProfessionalCareRequestPageDto,
} from './dto/care-request.dto';
import {
  CareRequestPageQueryDto,
  ProfessionalCareRequestQueryDto,
} from './dto/care-request-query.dto';
import { CreateCareRequestDto } from './dto/create-care-request.dto';
import { ProfessionalCareRequestsService } from './professional-care-requests.service';

const idPipe = new ParseUUIDPipe({ version: '4' });

/** A client's own care requests and the professionals who applied. */
@Roles('CLIENT')
@Controller('care-requests')
export class CareRequestsController {
  constructor(private readonly careRequests: CareRequestsService) {}

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCareRequestDto,
  ): Promise<ClientCareRequestDto> {
    return this.careRequests.create(user.id, dto);
  }

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() { page }: CareRequestPageQueryDto,
  ): Promise<CareRequestPageDto<ClientCareRequestDto>> {
    return this.careRequests.list(user.id, page);
  }

  @Get(':id')
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', idPipe) id: string,
  ): Promise<ClientCareRequestDetailDto> {
    return this.careRequests.get(user.id, id);
  }

  @Post(':id/applicants/viewed')
  @HttpCode(HttpStatus.NO_CONTENT)
  markApplicantsViewed(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', idPipe) id: string,
  ): Promise<void> {
    return this.careRequests.markApplicantsViewed(user.id, id);
  }

  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  close(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', idPipe) id: string,
  ): Promise<ClientCareRequestDetailDto> {
    return this.careRequests.close(user.id, id);
  }
}

/** Open requests in the professional's service category, and their applications. */
@Roles('PROFESSIONAL')
@Controller('professional/care-requests')
export class ProfessionalCareRequestsController {
  constructor(private readonly careRequests: ProfessionalCareRequestsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() { view, page }: ProfessionalCareRequestQueryDto,
  ): Promise<ProfessionalCareRequestPageDto> {
    return this.careRequests.list(user.id, view, page);
  }

  @Put(':id/application')
  apply(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', idPipe) id: string,
    @Body() { message }: ApplyCareRequestDto,
  ): Promise<ProfessionalCareRequestDto> {
    return this.careRequests.apply(user.id, id, message);
  }

  @Delete(':id/application')
  @HttpCode(HttpStatus.NO_CONTENT)
  withdraw(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', idPipe) id: string,
  ): Promise<void> {
    return this.careRequests.withdraw(user.id, id);
  }
}

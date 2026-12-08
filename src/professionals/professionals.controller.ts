import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Put,
  Query,
} from '@nestjs/common';

import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type {
  ProfessionalListingDto,
  ProfessionalSearchResultDto,
} from './dto/professional-listing.dto';
import type { ProfessionalProfileDto } from './dto/professional-profile.dto';
import {
  SearchProfessionalsQueryDto,
  ServiceAreasQueryDto,
} from './dto/search-professionals-query.dto';
import { UpdateProfessionalProfileDto } from './dto/update-professional-profile.dto';
import { ProfessionalsService } from './professionals.service';

const professionalIdPipe = new ParseUUIDPipe({ version: '4' });

@Controller('professionals')
export class ProfessionalsController {
  constructor(private readonly professionals: ProfessionalsService) {}

  @Roles('CLIENT')
  @Get()
  search(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: SearchProfessionalsQueryDto,
  ): Promise<ProfessionalSearchResultDto> {
    return this.professionals.search(user.id, query);
  }

  @Roles('CLIENT')
  @Get('areas')
  listServiceAreas(@Query() query: ServiceAreasQueryDto): Promise<string[]> {
    return this.professionals.listServiceAreas(query.category);
  }

  @Roles('PROFESSIONAL')
  @Get('me/profile')
  getMyProfile(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ProfessionalProfileDto> {
    return this.professionals.getMyProfile(user.id);
  }

  @Roles('PROFESSIONAL')
  @Patch('me/profile')
  updateMyProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfessionalProfileDto,
  ): Promise<ProfessionalProfileDto> {
    return this.professionals.updateMyProfile(user.id, dto);
  }

  @Roles('CLIENT')
  @Get(':id')
  getListing(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', professionalIdPipe) id: string,
  ): Promise<ProfessionalListingDto> {
    return this.professionals.getListing(user.id, id);
  }

  @Roles('CLIENT')
  @Put(':id/saved')
  @HttpCode(HttpStatus.NO_CONTENT)
  save(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', professionalIdPipe) id: string,
  ): Promise<void> {
    return this.professionals.save(user.id, id);
  }

  @Roles('CLIENT')
  @Delete(':id/saved')
  @HttpCode(HttpStatus.NO_CONTENT)
  unsave(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', professionalIdPipe) id: string,
  ): Promise<void> {
    return this.professionals.unsave(user.id, id);
  }
}

import { Body, Controller, Get, Patch } from '@nestjs/common';

import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ClientProfileService } from './client-profile.service';
import type { ClientProfileDto } from './dto/client-profile.dto';
import { UpdateClientProfileDto } from './dto/update-client-profile.dto';

/** The client's own contact details, never shown to other users. */
@Roles('CLIENT')
@Controller('client/profile')
export class ClientProfileController {
  constructor(private readonly clientProfile: ClientProfileService) {}

  @Get()
  get(@CurrentUser() user: AuthenticatedUser): Promise<ClientProfileDto> {
    return this.clientProfile.get(user.id);
  }

  @Patch()
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateClientProfileDto,
  ): Promise<ClientProfileDto> {
    return this.clientProfile.update(user.id, dto);
  }
}

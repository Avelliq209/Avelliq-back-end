import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Put,
} from '@nestjs/common';

import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ProfessionalDetailsDto } from './dto/professional-details.dto';
import { SubmitProfessionalRegistrationDto } from './dto/submit-professional-registration.dto';
import { ProfessionalOnboardingService } from './professional-onboarding.service';

@Roles('PROFESSIONAL')
@Controller('professionals/me')
export class ProfessionalOnboardingController {
  constructor(private readonly onboarding: ProfessionalOnboardingService) {}

  /** The questionnaire answered before the professional dashboard opens. */
  @Put('registration')
  @HttpCode(HttpStatus.NO_CONTENT)
  submitRegistration(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SubmitProfessionalRegistrationDto,
  ): Promise<void> {
    return this.onboarding.submitRegistration(user.id, dto);
  }

  @Get('details')
  getDetails(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ProfessionalDetailsDto> {
    return this.onboarding.getDetails(user.id);
  }

  @Put('details')
  saveDetails(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ProfessionalDetailsDto,
  ): Promise<ProfessionalDetailsDto> {
    return this.onboarding.saveDetails(user.id, dto);
  }
}

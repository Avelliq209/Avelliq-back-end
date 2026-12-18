import { Module } from '@nestjs/common';

import { ProfessionalOnboardingController } from './professional-onboarding.controller';
import { ProfessionalOnboardingService } from './professional-onboarding.service';

@Module({
  controllers: [ProfessionalOnboardingController],
  providers: [ProfessionalOnboardingService],
})
export class ProfessionalOnboardingModule {}

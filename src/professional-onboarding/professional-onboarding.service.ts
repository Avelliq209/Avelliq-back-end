import { BadRequestException, Injectable } from '@nestjs/common';

import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { ProfessionalDetailsAnswers } from './dto/professional-details.dto';
import type { SubmitProfessionalRegistrationDto } from './dto/submit-professional-registration.dto';
import { listingCategoryFor } from './professional-onboarding-options';

const WORKLOAD_RANGE_MESSAGE =
  'Your maximum weekly workload must be at least your minimum.';

const isAnswered = (value: unknown) =>
  value !== undefined &&
  value !== null &&
  value !== '' &&
  !(Array.isArray(value) && value.length === 0);

/** Drops blank answers so a cleared field is removed rather than stored empty. */
export const compactAnswers = (
  answers: ProfessionalDetailsAnswers,
): ProfessionalDetailsAnswers =>
  Object.fromEntries(
    Object.entries(answers).filter(([, value]) => isAnswered(value)),
  );

@Injectable()
export class ProfessionalOnboardingService {
  constructor(private readonly prisma: PrismaService) {}

  async submitRegistration(
    userId: string,
    dto: SubmitProfessionalRegistrationDto,
  ): Promise<void> {
    const registration = {
      legalName: dto.legalName,
      services: dto.services,
      hasQualifications: dto.hasQualifications,
    };
    const profile = await this.prisma.professionalProfile.findUniqueOrThrow({
      where: { userId },
      select: { serviceCategory: true },
    });

    await this.prisma.$transaction([
      this.prisma.professionalRegistration.upsert({
        where: { userId },
        create: { userId, ...registration },
        update: registration,
      }),
      this.prisma.professionalProfile.update({
        where: { userId },
        data: {
          phoneNumber: dto.phoneNumber,
          city: dto.city,
          state: dto.state,
          zipCode: dto.zipCode,
          backgroundCheckConsentAt: new Date(),
          serviceCategory:
            profile.serviceCategory ?? listingCategoryFor(dto.services),
        },
      }),
    ]);
  }

  async getDetails(userId: string): Promise<ProfessionalDetailsAnswers> {
    const details = await this.prisma.professionalDetails.findUnique({
      where: { userId },
      select: { answers: true },
    });
    return (details?.answers ?? {}) as ProfessionalDetailsAnswers;
  }

  async saveDetails(
    userId: string,
    dto: ProfessionalDetailsAnswers,
  ): Promise<ProfessionalDetailsAnswers> {
    const { minWeeklyHours, maxWeeklyHours } = dto;
    if (
      minWeeklyHours !== undefined &&
      maxWeeklyHours !== undefined &&
      maxWeeklyHours < minWeeklyHours
    ) {
      throw new BadRequestException(WORKLOAD_RANGE_MESSAGE);
    }

    const answers = compactAnswers(dto);
    const stored = answers as Prisma.InputJsonObject;
    await this.prisma.professionalDetails.upsert({
      where: { userId },
      create: { userId, answers: stored },
      update: { answers: stored },
    });
    return answers;
  }
}

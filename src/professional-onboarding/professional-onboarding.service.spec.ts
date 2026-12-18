import { BadRequestException } from '@nestjs/common';

jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));
import type { PrismaService } from '../prisma/prisma.service';
import { listingCategoryFor } from './professional-onboarding-options';
import {
  compactAnswers,
  ProfessionalOnboardingService,
} from './professional-onboarding.service';

describe('listingCategoryFor', () => {
  it('uses the first chosen service that Find Care lists, in option order', () => {
    expect(listingCategoryFor(['event-support', 'pet-care', 'childcare'])).toBe(
      'childcare',
    );
    expect(listingCategoryFor(['senior-support'])).toBe('senior-care');
  });

  it('is null when no chosen service can be listed', () => {
    expect(listingCategoryFor(['education-tutoring', 'travel-support'])).toBe(
      null,
    );
  });
});

describe('compactAnswers', () => {
  it('drops blank answers and keeps the rest', () => {
    expect(
      compactAnswers({
        currentTitle: '',
        clientTypes: [],
        workingStyles: ['structured'],
        autonomyPreference: 3,
        overnightRate: 0,
      }),
    ).toEqual({
      workingStyles: ['structured'],
      autonomyPreference: 3,
      overnightRate: 0,
    });
  });
});

describe('ProfessionalOnboardingService.saveDetails', () => {
  const upsert = jest.fn().mockResolvedValue({});
  const service = new ProfessionalOnboardingService({
    professionalDetails: { upsert },
  } as unknown as PrismaService);

  it('rejects a maximum workload below the minimum', async () => {
    await expect(
      service.saveDetails('user-1', { minWeeklyHours: 30, maxWeeklyHours: 20 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('stores only the answered questions', async () => {
    await expect(
      service.saveDetails('user-1', {
        currentTitle: 'Nanny',
        about: '',
      } as never),
    ).resolves.toEqual({ currentTitle: 'Nanny' });
    expect(upsert).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      create: { userId: 'user-1', answers: { currentTitle: 'Nanny' } },
      update: { answers: { currentTitle: 'Nanny' } },
    });
  });
});

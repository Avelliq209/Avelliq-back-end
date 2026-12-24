import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import type { NotificationsService } from '../notifications/notifications.service';
import type { PrismaService } from '../prisma/prisma.service';
import { UpdateProfessionalProfileDto } from './dto/update-professional-profile.dto';
import { ProfessionalsService, resolveCareType } from './professionals.service';

// The real service pulls in @nestjs/config, which Jest cannot load as ESM; these tests pass a fake client.
jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../notifications/notifications.service', () => ({
  NotificationsService: class {},
}));

/** Runs transactions against the same fake, which is enough when nothing needs rolling back. */
const withTransactions = <T extends object>(prisma: T) =>
  Object.assign(prisma, {
    $transaction: (work: (tx: T) => Promise<unknown>) => work(prisma),
  }) as unknown as PrismaService;

const USER_ID = '22222222-2222-2222-2222-222222222222';

const record = {
  firstName: 'Emily',
  lastName: 'Chen',
  city: 'Brooklyn',
  state: 'NY',
  serviceCategory: 'childcare',
  careType: 'Nannies',
  roleTitle: 'Nanny',
  hourlyRate: 30,
  experienceYears: 4,
  availableDays: [5, 1, 3],
  serviceArea: '',
  headline: 'Warm, patient nanny',
  tagline: '',
  about: 'Four years with toddlers.',
  likes: '',
  dislikes: '',
  pitch: '',
  applicationStatus: 'PENDING_REVIEW' as const,
  backgroundCheckedAt: null,
};

describe('resolveCareType', () => {
  it('keeps the current care type when only other fields change', () => {
    expect(resolveCareType('childcare', 'Nannies', undefined)).toBe('Nannies');
  });

  it('clears a care type that no longer fits a new category', () => {
    expect(resolveCareType('pet-care', 'Nannies', undefined)).toBeNull();
  });

  it('accepts a care type from the category', () => {
    expect(resolveCareType('pet-care', null, 'Pet walkers')).toBe(
      'Pet walkers',
    );
  });

  it('clears the care type on null or an empty string', () => {
    expect(resolveCareType('childcare', 'Nannies', null)).toBeNull();
    expect(resolveCareType('childcare', 'Nannies', '')).toBeNull();
  });

  it('rejects a care type from another category', () => {
    expect(() => resolveCareType('childcare', null, 'Pet walkers')).toThrow(
      BadRequestException,
    );
  });
});

describe('ProfessionalsService', () => {
  const findUnique = jest.fn();
  const update = jest.fn();
  const notify = jest.fn();
  const prisma = withTransactions({
    professionalProfile: { findUnique, update },
  });
  const service = new ProfessionalsService(prisma, {
    notify,
  } as unknown as NotificationsService);

  beforeEach(() => {
    [findUnique, update, notify].forEach((mock) => mock.mockReset());
  });

  it('returns the profile with defaults, sorted days and completion', async () => {
    findUnique.mockResolvedValue(record);

    const profile = await service.getMyProfile(USER_ID);

    expect(profile).toMatchObject({
      serviceArea: 'Brooklyn, NY',
      availableDays: [1, 3, 5],
      isVerified: false,
      isBackgroundChecked: false,
      completion: {
        hasRequiredFields: true,
        isListed: false,
        nextStep: 'Add a tagline',
      },
    });
    expect(profile).not.toHaveProperty('city');
    expect(profile).not.toHaveProperty('backgroundCheckedAt');
  });

  it('marks approved professionals as verified', async () => {
    findUnique.mockResolvedValue({
      ...record,
      applicationStatus: 'APPROVED',
    });

    await expect(service.getMyProfile(USER_ID)).resolves.toMatchObject({
      isVerified: true,
      completion: { isListed: true },
    });
  });

  it('404s when the user has no professional profile', async () => {
    findUnique.mockResolvedValue(null);

    await expect(service.getMyProfile(USER_ID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('clears the old care type when the category changes', async () => {
    findUnique.mockResolvedValue({
      serviceCategory: 'childcare',
      careType: 'Nannies',
    });
    update.mockResolvedValue({
      ...record,
      serviceCategory: 'pet-care',
      careType: null,
    });

    await service.updateMyProfile(USER_ID, { serviceCategory: 'pet-care' });

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: USER_ID },
        data: { serviceCategory: 'pet-care', careType: null },
      }),
    );
  });

  it('tells the professional their profile was updated, in the same transaction', async () => {
    findUnique.mockResolvedValue({
      serviceCategory: 'childcare',
      careType: null,
    });
    update.mockResolvedValue(record);

    await service.updateMyProfile(USER_ID, { tagline: 'Patient and kind' });

    expect(notify).toHaveBeenCalledWith(
      [expect.objectContaining({ userId: USER_ID, title: 'Profile updated' })],
      prisma,
    );
  });
});

describe('ProfessionalsService Find Care', () => {
  const CLIENT_ID = '33333333-3333-3333-3333-333333333333';
  const count = jest.fn();
  const findMany = jest.fn();
  const findFirst = jest.fn();
  const createMany = jest.fn();
  const deleteMany = jest.fn();
  const notify = jest.fn();
  const service = new ProfessionalsService(
    withTransactions({
      professionalProfile: { count, findMany, findFirst },
      savedProfessional: { createMany, deleteMany },
      review: { groupBy: () => Promise.resolve([]) },
    }),
    { notify } as unknown as NotificationsService,
  );

  const listing = (overrides: object = {}) => ({
    ...record,
    userId: USER_ID,
    user: { savedByClients: [] },
    ...overrides,
  });

  beforeEach(() => {
    [count, findMany, findFirst, createMany, deleteMany, notify].forEach(
      (mock) => mock.mockReset(),
    );
  });

  it('clamps the page to the last one and pages with skip and take', async () => {
    count.mockResolvedValue(8);
    findMany.mockResolvedValue([listing()]);

    const result = await service.search(CLIENT_ID, {
      category: 'childcare',
      page: 5,
    });

    expect(result).toMatchObject({
      total: 8,
      page: 2,
      pageSize: 6,
      pageCount: 2,
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 6, take: 6 }),
    );
  });

  it('maps listings with the area fallback and whether the client saved them', async () => {
    count.mockResolvedValue(1);
    findMany.mockResolvedValue([
      listing({ user: { savedByClients: [{ clientId: CLIENT_ID }] } }),
    ]);

    const { items } = await service.search(CLIENT_ID, {
      category: 'childcare',
    });

    expect(items).toEqual([
      expect.objectContaining({
        id: USER_ID,
        role: 'Nanny',
        area: 'Brooklyn, NY',
        availableDays: [1, 3, 5],
        isSaved: true,
      }),
    ]);
    expect(items[0]).not.toHaveProperty('user');
  });

  it('404s for a professional who is not listed', async () => {
    findFirst.mockResolvedValue(null);

    await expect(service.getListing(CLIENT_ID, USER_ID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('lists distinct service areas alphabetically', async () => {
    findMany.mockResolvedValue([
      { serviceArea: '', city: 'Queens', state: 'NY' },
      { serviceArea: 'Brooklyn, NY', city: 'Brooklyn', state: 'NY' },
      { serviceArea: '', city: 'Brooklyn', state: 'NY' },
    ]);

    await expect(service.listServiceAreas('childcare')).resolves.toEqual([
      'Brooklyn, NY',
      'Queens, NY',
    ]);
  });

  it('saves only listed professionals', async () => {
    count.mockResolvedValue(0);
    await expect(service.save(CLIENT_ID, USER_ID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(createMany).not.toHaveBeenCalled();

    count.mockResolvedValue(1);
    createMany.mockResolvedValue({ count: 1 });
    await service.save(CLIENT_ID, USER_ID);
    expect(createMany).toHaveBeenCalledWith({
      data: { clientId: CLIENT_ID, professionalId: USER_ID },
      skipDuplicates: true,
    });
  });

  it('notifies the professional the first time a client saves them, not on repeats', async () => {
    count.mockResolvedValue(1);
    createMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });

    await service.save(CLIENT_ID, USER_ID);
    await service.save(CLIENT_ID, USER_ID);

    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          userId: USER_ID,
          title: 'Your profile was saved',
        }),
      ],
      expect.anything(),
    );
  });

  it('unsaves idempotently', async () => {
    deleteMany.mockResolvedValue({ count: 0 });
    await expect(service.unsave(CLIENT_ID, USER_ID)).resolves.toBeUndefined();
  });
});

describe('UpdateProfessionalProfileDto', () => {
  const errorsFor = (body: object) =>
    validateSync(plainToInstance(UpdateProfessionalProfileDto, body)).map(
      ({ property }) => property,
    );

  it('accepts a partial update and trims text', () => {
    const dto = plainToInstance(UpdateProfessionalProfileDto, {
      headline: '  Warm, patient nanny  ',
    });

    expect(validateSync(dto)).toEqual([]);
    expect(dto.headline).toBe('Warm, patient nanny');
  });

  it('allows clearing numbers and the care type with null', () => {
    expect(
      errorsFor({ hourlyRate: null, experienceYears: null, careType: null }),
    ).toEqual([]);
  });

  it('rejects null for text, days and category', () => {
    expect(
      errorsFor({ about: null, availableDays: null, serviceCategory: null }),
    ).toEqual(['serviceCategory', 'availableDays', 'about']);
  });

  it('rejects out-of-range rates, years and weekdays', () => {
    expect(
      errorsFor({
        hourlyRate: 2,
        experienceYears: 61,
        availableDays: [1, 7],
      }),
    ).toEqual(['hourlyRate', 'experienceYears', 'availableDays']);
  });

  it('rejects repeated weekdays and fractional rates', () => {
    expect(errorsFor({ availableDays: [1, 1], hourlyRate: 30.5 })).toEqual([
      'hourlyRate',
      'availableDays',
    ]);
  });
});

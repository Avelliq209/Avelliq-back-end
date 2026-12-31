import type { PrismaService } from '../prisma/prisma.service';
import { percentChange, userActivity } from './admin-overview-mappers';
import { AdminOverviewService } from './admin-overview.service';

// The real service pulls in @nestjs/config, which Jest cannot load as ESM; these tests pass a fake client.
jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));

const NOW = new Date('2026-12-24T12:00:00Z');
const at = (time: string) => new Date(`2026-12-24T${time}:00Z`);

const parties = {
  reference: 'AV-261224-7KQ2',
  serviceCategory: 'childcare',
  client: { email: 'a@example.com', clientProfile: { fullName: 'Ada Obi' } },
  professional: { email: 'p@example.com', professionalProfile: null },
};

const user = {
  id: 'u1',
  email: 'sam@example.com',
  role: 'CLIENT' as const,
  emailVerifiedAt: null,
  suspendedAt: null,
  createdAt: at('09:00'),
  clientProfile: { fullName: 'Sam Lee', phoneNumber: null, city: null },
  professionalProfile: null,
};

describe('percentChange', () => {
  it('rounds growth and decline', () => {
    expect(percentChange(115, 100)).toBe(15);
    expect(percentChange(2, 3)).toBe(-33);
    expect(percentChange(0, 4)).toBe(-100);
  });

  it('is null without anything to compare with', () => {
    expect(percentChange(5, 0)).toBeNull();
  });
});

describe('userActivity', () => {
  it('tells client sign-ups from professional applications', () => {
    expect(userActivity(user)).toMatchObject({
      kind: 'registration',
      name: 'Sam Lee',
      status: 'pending',
    });
    expect(
      userActivity({
        ...user,
        role: 'PROFESSIONAL',
        clientProfile: null,
        professionalProfile: {
          firstName: 'Eneoma',
          lastName: 'Adebayo',
          phoneNumber: null,
          city: null,
          state: null,
          serviceArea: '',
          applicationStatus: 'REJECTED',
        },
      }),
    ).toMatchObject({
      kind: 'application',
      name: 'Eneoma Adebayo',
      status: 'action-required',
    });
  });
});

describe('AdminOverviewService', () => {
  const prisma = {
    user: { count: jest.fn(), findMany: jest.fn() },
    booking: {
      count: jest.fn(),
      aggregate: jest.fn(),
      groupBy: jest.fn(),
      findMany: jest.fn(),
    },
    review: { findMany: jest.fn() },
  };
  const service = new AdminOverviewService(prisma as unknown as PrismaService);

  beforeEach(() => jest.resetAllMocks());

  it('compares totals with the period before', async () => {
    prisma.user.count
      .mockResolvedValueOnce(12)
      .mockResolvedValueOnce(10)
      .mockResolvedValueOnce(4)
      .mockResolvedValueOnce(0);
    prisma.booking.count.mockResolvedValueOnce(3).mockResolvedValueOnce(6);
    prisma.booking.aggregate
      .mockResolvedValueOnce({ _sum: { totalCents: 30_000 } })
      .mockResolvedValueOnce({ _sum: { totalCents: null } });

    await expect(service.totals('7-days', NOW)).resolves.toEqual({
      users: { value: 12, change: 20 },
      professionals: { value: 4, change: null },
      bookings: { value: 3, change: -50 },
      revenueCents: { value: 30_000, change: null },
    });

    const start = new Date('2026-12-17T12:00:00Z');
    expect(prisma.booking.count).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: expect.objectContaining({
          createdAt: { gte: new Date('2026-12-10T12:00:00Z'), lt: start },
        }) as unknown,
      }),
    );
  });

  it('ranks the four most booked services by share of all bookings', async () => {
    const group = (serviceCategory: string, count: number) => ({
      serviceCategory,
      _count: { _all: count },
    });
    prisma.booking.groupBy.mockResolvedValue([
      group('pet-care', 1),
      group('childcare', 5),
      group('concierge', 1),
      group('senior-care', 2),
      group('housekeeping', 1),
    ]);

    await expect(service.topServices()).resolves.toEqual([
      { service: 'childcare', bookings: 5, share: 50 },
      { service: 'senior-care', bookings: 2, share: 20 },
      { service: 'concierge', bookings: 1, share: 10 },
      { service: 'housekeeping', bookings: 1, share: 10 },
    ]);
  });

  it('has no top services before the first booking', async () => {
    prisma.booking.groupBy.mockResolvedValue([]);
    await expect(service.topServices()).resolves.toEqual([]);
  });

  it('merges the latest events, newest first', async () => {
    prisma.booking.findMany
      .mockResolvedValueOnce([
        {
          ...parties,
          status: 'CONFIRMED',
          startsAt: new Date('2026-12-26T10:00:00Z'),
          endsAt: new Date('2026-12-26T12:00:00Z'),
          createdAt: at('10:00'),
        },
      ])
      .mockResolvedValueOnce([
        {
          ...parties,
          totalCents: 15_000,
          paidAt: at('10:01'),
          refundedAt: null,
        },
      ]);
    prisma.user.findMany.mockResolvedValue([user]);
    prisma.review.findMany.mockResolvedValue([
      {
        id: 'r1',
        rating: 5,
        status: 'FLAGGED',
        createdAt: at('11:00'),
        booking: parties,
      },
    ]);

    const activity = await service.activity(NOW);

    expect(
      activity.map(({ kind, status, name }) => [kind, status, name]),
    ).toEqual([
      ['review', 'flagged', 'Ada Obi'],
      ['payment', 'paid', 'Ada Obi'],
      ['booking', 'upcoming', 'Ada Obi'],
      ['registration', 'pending', 'Sam Lee'],
    ]);
  });
});

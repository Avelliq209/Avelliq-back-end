import { OPEN_CARE_REQUEST_WHERE } from '../care-requests/care-request-options';
import { UnauthorizedException } from '@nestjs/common';

import type { PrismaService } from '../prisma/prisma.service';

// The real service pulls in @nestjs/config, which Jest cannot load as ESM; these tests pass a fake client.
jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));
import { DashboardService, firstNameOf } from './dashboard.service';

const USER_ID = '11111111-1111-1111-1111-111111111111';
const NOW = new Date('2026-12-07T18:00:00.000Z');

const booking = {
  reference: 'AV-261209-ABCD',
  status: 'CONFIRMED' as const,
  serviceCategory: 'childcare',
  serviceDetail: 'Babysitting',
  location: 'At your home · Brooklyn, NY',
  startsAt: new Date('2026-12-09T15:00:00.000Z'),
  endsAt: new Date('2026-12-09T18:00:00.000Z'),
  professional: {
    id: 'pro-1',
    email: 'emily@example.com',
    professionalProfile: { firstName: 'Emily', lastName: 'Chen' },
  },
};

function createPrisma() {
  return {
    user: { findUnique: jest.fn() },
    notification: { count: jest.fn() },
    booking: { count: jest.fn(), findFirst: jest.fn() },
    careRequest: { count: jest.fn() },
    careRequestApplication: { count: jest.fn() },
    savedProfessional: { count: jest.fn() },
    $queryRaw: jest.fn(),
  };
}

describe('DashboardService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: DashboardService;

  beforeEach(() => {
    prisma = createPrisma();
    service = new DashboardService(prisma as unknown as PrismaService);
  });

  describe('getHeader', () => {
    beforeEach(() => prisma.notification.count.mockResolvedValue(5));

    it('returns a client name, city and unread notification count', async () => {
      prisma.user.findUnique.mockResolvedValue({
        email: 'client@example.com',
        clientProfile: { fullName: 'Omotola Jinadu', city: 'New York, NY' },
        professionalProfile: null,
      });

      await expect(service.getHeader(USER_ID)).resolves.toEqual({
        fullName: 'Omotola Jinadu',
        firstName: 'Omotola',
        location: 'New York, NY',
        unreadNotifications: 5,
      });
      expect(prisma.notification.count).toHaveBeenCalledWith({
        where: { userId: USER_ID, readAt: null },
      });
    });

    it("builds a professional's name and location from their profile", async () => {
      prisma.user.findUnique.mockResolvedValue({
        email: 'pro@example.com',
        clientProfile: null,
        professionalProfile: {
          firstName: 'Emily',
          lastName: 'Chen',
          city: 'Brooklyn',
          state: 'NY',
        },
      });

      await expect(service.getHeader(USER_ID)).resolves.toMatchObject({
        fullName: 'Emily Chen',
        firstName: 'Emily',
        location: 'Brooklyn, NY',
      });
    });

    it('rejects a user that no longer exists', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.getHeader(USER_ID)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });

  describe('getOverview', () => {
    beforeEach(() => {
      prisma.booking.count.mockResolvedValue(2);
      prisma.booking.findFirst.mockResolvedValue(booking);
      prisma.careRequest.count.mockResolvedValue(2);
      prisma.careRequestApplication.count.mockResolvedValue(3);
      prisma.savedProfessional.count.mockResolvedValue(8);
      prisma.$queryRaw.mockResolvedValue([{ count: 2 }]);
    });

    it('summarises the account and maps the next booking', async () => {
      await expect(service.getOverview(USER_ID, NOW)).resolves.toEqual({
        upcomingBookings: 2,
        nextBooking: {
          id: 'AV-261209-ABCD',
          status: 'confirmed',
          serviceCategory: 'childcare',
          serviceDetail: 'Babysitting',
          location: 'At your home · Brooklyn, NY',
          startsAt: '2026-12-09T15:00:00.000Z',
          endsAt: '2026-12-09T18:00:00.000Z',
          professional: {
            id: 'pro-1',
            fullName: 'Emily Chen',
            firstName: 'Emily',
            photoUrl: null,
          },
        },
        activeCareRequests: 2,
        newApplicants: 3,
        savedProfessionals: 8,
        unreadMessages: 2,
      });
    });

    it('counts pending and confirmed bookings that have not ended', async () => {
      await service.getOverview(USER_ID, NOW);

      const upcoming = {
        clientId: USER_ID,
        status: { in: ['PENDING', 'CONFIRMED'] },
        endsAt: { gt: NOW },
      };
      expect(prisma.booking.count).toHaveBeenCalledWith({ where: upcoming });
      expect(prisma.booking.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: upcoming,
          orderBy: { startsAt: 'asc' },
        }),
      );
    });

    it('only counts unviewed applications to open requests', async () => {
      await service.getOverview(USER_ID, NOW);

      expect(prisma.careRequestApplication.count).toHaveBeenCalledWith({
        where: {
          viewedAt: null,
          careRequest: {
            clientId: USER_ID,
            ...OPEN_CARE_REQUEST_WHERE(NOW),
          },
        },
      });
    });

    it('returns a null next booking when nothing is scheduled', async () => {
      prisma.booking.count.mockResolvedValue(0);
      prisma.booking.findFirst.mockResolvedValue(null);

      const overview = await service.getOverview(USER_ID, NOW);

      expect(overview.upcomingBookings).toBe(0);
      expect(overview.nextBooking).toBeNull();
    });
  });

  it.each([
    ['Omotola Jinadu', 'Omotola'],
    ['  Ada  ', 'Ada'],
    ['Mary Ann Smith', 'Mary'],
  ])('takes the first name of %p', (fullName, expected) => {
    expect(firstNameOf(fullName)).toBe(expected);
  });
});

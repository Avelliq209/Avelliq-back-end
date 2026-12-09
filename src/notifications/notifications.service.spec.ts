import { NotFoundException } from '@nestjs/common';

import type { PrismaService } from '../prisma/prisma.service';

// PrismaService imports @nestjs/config, which Jest cannot load as ESM; the tests pass a fake instead.
jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));
import {
  NOTIFICATION_LIST_LIMIT,
  NotificationsService,
} from './notifications.service';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const NOTIFICATION_ID = '22222222-2222-4222-8222-222222222222';
const CREATED_AT = new Date('2026-12-09T10:00:00.000Z');

const record = (readAt: Date | null = null) => ({
  id: NOTIFICATION_ID,
  category: 'BOOKING',
  title: 'Booking confirmed',
  body: 'Your booking with Grace Okafor for Dec 11, 2026 has been confirmed.',
  href: '/dashboard/bookings',
  readAt,
  createdAt: CREATED_AT,
});

describe('NotificationsService', () => {
  const prisma = {
    notification: {
      createMany: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      groupBy: jest.fn(),
      updateMany: jest.fn(),
    },
  };
  const service = new NotificationsService(prisma as unknown as PrismaService);

  beforeEach(() => jest.resetAllMocks());

  it('lists the newest notifications with unread counts for every category', async () => {
    prisma.notification.findMany.mockResolvedValue([record()]);
    prisma.notification.groupBy.mockResolvedValue([
      { category: 'BOOKING', _count: { _all: 2 } },
      { category: 'PAYMENT', _count: { _all: 1 } },
    ]);

    const result = await service.list(USER_ID);

    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: USER_ID },
        take: NOTIFICATION_LIST_LIMIT,
      }),
    );
    expect(result).toEqual({
      items: [expect.objectContaining({ id: NOTIFICATION_ID, isRead: false })],
      unreadCount: 3,
      unreadByCategory: { BOOKING: 2, PAYMENT: 1, MESSAGE: 0, ACCOUNT: 0 },
    });
    expect(result.items[0]).not.toHaveProperty('readAt');
  });

  it('marks only an unread notification owned by the caller as read', async () => {
    prisma.notification.findFirst.mockResolvedValue(record(new Date()));

    const result = await service.markRead(USER_ID, NOTIFICATION_ID);

    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { id: NOTIFICATION_ID, userId: USER_ID, readAt: null },
      data: { readAt: expect.any(Date) as unknown },
    });
    expect(result.isRead).toBe(true);
  });

  it('404s for a notification that belongs to someone else', async () => {
    prisma.notification.findFirst.mockResolvedValue(null);

    await expect(
      service.markRead(USER_ID, NOTIFICATION_ID),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('skips the insert when there is nobody to notify', async () => {
    await service.notify([]);

    expect(prisma.notification.createMany).not.toHaveBeenCalled();
  });
});

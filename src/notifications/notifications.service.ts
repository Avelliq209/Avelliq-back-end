import { Injectable, NotFoundException } from '@nestjs/common';

import type { Prisma } from '../generated/prisma/client';
import type { NotificationCategory } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_SELECT,
  type NotificationDto,
  type NotificationListDto,
  toNotification,
} from './dto/notification.dto';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  NOTIFICATION_PREFERENCES_SELECT,
  type NotificationPreferencesDto,
  type UpdateNotificationPreferencesDto,
} from './dto/notification-preferences.dto';
import type { NotificationContent } from './notification-templates';

export const NOTIFICATION_LIST_LIMIT = 50;

export interface NotificationDelivery extends NotificationContent {
  userId: string;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Skips users who turned in-app notifications off, unless the notice is essential.
   * Pass the transaction client when the notification must commit or roll back with the action.
   */
  async notify(
    deliveries: NotificationDelivery[],
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    if (deliveries.length === 0) return;
    const optedOut = await db.notificationPreference.findMany({
      where: {
        userId: { in: deliveries.map(({ userId }) => userId) },
        inApp: false,
      },
      select: { userId: true },
    });
    const optedOutIds = new Set(optedOut.map(({ userId }) => userId));
    const data = deliveries.flatMap(({ isEssential, ...notification }) =>
      isEssential || !optedOutIds.has(notification.userId)
        ? [notification]
        : [],
    );
    if (data.length === 0) return;
    await db.notification.createMany({ data });
  }

  async getPreferences(userId: string): Promise<NotificationPreferencesDto> {
    const preferences = await this.prisma.notificationPreference.findUnique({
      where: { userId },
      select: NOTIFICATION_PREFERENCES_SELECT,
    });
    return preferences ?? DEFAULT_NOTIFICATION_PREFERENCES;
  }

  updatePreferences(
    userId: string,
    changes: UpdateNotificationPreferencesDto,
  ): Promise<NotificationPreferencesDto> {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      create: { userId, ...changes },
      update: changes,
      select: NOTIFICATION_PREFERENCES_SELECT,
    });
  }

  /** Replaces the previous notification with the same link, so a busy conversation shows once. */
  async replaceByLink(
    delivery: NotificationDelivery & { href: string },
    db: Prisma.TransactionClient,
  ): Promise<void> {
    const { userId, category, href } = delivery;
    await db.notification.deleteMany({ where: { userId, category, href } });
    await this.notify([delivery], db);
  }

  async markReadByLink(userId: string, href: string): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { userId, href, readAt: null },
      data: { readAt: new Date() },
    });
  }

  async list(userId: string): Promise<NotificationListDto> {
    const [records, unreadGroups] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: NOTIFICATION_LIST_LIMIT,
        select: NOTIFICATION_SELECT,
      }),
      this.prisma.notification.groupBy({
        by: ['category'],
        where: { userId, readAt: null },
        _count: { _all: true },
      }),
    ]);

    const unreadByCategory = Object.fromEntries(
      NOTIFICATION_CATEGORIES.map((category) => [category, 0]),
    ) as Record<NotificationCategory, number>;
    for (const group of unreadGroups) {
      unreadByCategory[group.category] = group._count._all;
    }

    return {
      items: records.map(toNotification),
      unreadCount: Object.values(unreadByCategory).reduce((a, b) => a + b, 0),
      unreadByCategory,
    };
  }

  /** Idempotent: an already read notification keeps its original read time. */
  async markRead(userId: string, id: string): Promise<NotificationDto> {
    await this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
    const notification = await this.prisma.notification.findFirst({
      where: { id, userId },
      select: NOTIFICATION_SELECT,
    });
    if (!notification) throw new NotFoundException('Notification not found.');
    return toNotification(notification);
  }

  async markAllRead(userId: string): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
  }
}

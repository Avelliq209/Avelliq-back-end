import type { Prisma } from '../../generated/prisma/client';
import {
  NotificationCategory,
  type NotificationCategory as Category,
} from '../../generated/prisma/enums';

export const NOTIFICATION_CATEGORIES = Object.values(NotificationCategory);

export class NotificationDto {
  id: string;
  category: Category;
  title: string;
  body: string;
  href: string | null;
  isRead: boolean;
  createdAt: Date;
}

export class NotificationListDto {
  items: NotificationDto[];
  unreadCount: number;
  unreadByCategory: Record<Category, number>;
}

export const NOTIFICATION_SELECT = {
  id: true,
  category: true,
  title: true,
  body: true,
  href: true,
  readAt: true,
  createdAt: true,
} satisfies Prisma.NotificationSelect;

type NotificationRecord = Prisma.NotificationGetPayload<{
  select: typeof NOTIFICATION_SELECT;
}>;

export const toNotification = ({
  readAt,
  ...notification
}: NotificationRecord): NotificationDto => ({
  ...notification,
  isRead: readAt !== null,
});

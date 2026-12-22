import { IsBoolean } from 'class-validator';

import { IfPresent } from '../../auth/dto/validators';
import type { Prisma } from '../../generated/prisma/client';

/** Only in-app notifications are sent today; the other choices are kept for when those channels exist. */
export class NotificationPreferencesDto {
  email: boolean;
  push: boolean;
  sms: boolean;
  inApp: boolean;
}

/** Applies until the user changes a setting; mirrors the column defaults in schema.prisma. */
export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferencesDto = {
  email: true,
  push: true,
  sms: false,
  inApp: true,
};

export const NOTIFICATION_PREFERENCES_SELECT = {
  email: true,
  push: true,
  sms: true,
  inApp: true,
} satisfies Prisma.NotificationPreferenceSelect;

export class UpdateNotificationPreferencesDto {
  @IfPresent()
  @IsBoolean()
  email?: boolean;

  @IfPresent()
  @IsBoolean()
  push?: boolean;

  @IfPresent()
  @IsBoolean()
  sms?: boolean;

  @IfPresent()
  @IsBoolean()
  inApp?: boolean;
}

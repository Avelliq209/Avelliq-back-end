import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';

import { generateOpaqueToken, hashToken } from '../common/crypto/tokens';
import type { EnvironmentVariables } from '../config/environment';
import { Mailer } from '../mail/mailer';
import { notificationTemplates } from '../notifications/notification-templates';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { PASSWORD_RESET_TOKEN_TTL_MS } from './auth.constants';
import { buildPasswordResetEmail } from './auth-emails';
import { SessionsService } from './sessions.service';

@Injectable()
export class PasswordResetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: Mailer,
    private readonly sessions: SessionsService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  // Responds the same way whether or not the email has an account, so it cannot be used to discover users.
  async sendResetLink(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (!user) return;

    const token = generateOpaqueToken();
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + PASSWORD_RESET_TOKEN_TTL_MS),
      },
    });

    const clientUrl = this.config.get('CLIENT_URL', { infer: true });
    const resetUrl = new URL('/reset-password', clientUrl);
    resetUrl.searchParams.set('token', token);

    await this.mailer.send(
      buildPasswordResetEmail(
        email,
        resetUrl.toString(),
        PASSWORD_RESET_TOKEN_TTL_MS / 60_000,
        clientUrl,
      ),
    );
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const resetToken = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(token) },
      select: { userId: true, expiresAt: true, usedAt: true },
    });

    if (
      !resetToken ||
      resetToken.usedAt ||
      resetToken.expiresAt <= new Date()
    ) {
      throw new BadRequestException(
        'This reset link is invalid or has expired. Please request a new one.',
      );
    }

    const passwordHash = await argon2.hash(newPassword);
    const { userId } = resetToken;

    await this.prisma.$transaction(async (tx) => {
      const { role } = await tx.user.update({
        where: { id: userId },
        data: { passwordHash },
        select: { role: true },
      });
      await tx.passwordResetToken.updateMany({
        where: { userId, usedAt: null },
        data: { usedAt: new Date() },
      });
      await this.sessions.revokeAllForUser(userId, tx);
      await this.notifications.notify(
        [{ userId, ...notificationTemplates.passwordChanged(role) }],
        tx,
      );
    });
  }
}

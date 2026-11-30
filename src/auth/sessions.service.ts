import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import {
  ACCESS_TOKEN_AUDIENCE,
  type AccessTokenPayload,
  type AuthenticatedUser,
} from '../common/auth/authenticated-user';
import { generateOpaqueToken, hashToken } from '../common/crypto/tokens';
import type { EnvironmentVariables } from '../config/environment';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const DAY_MS = 24 * 60 * 60 * 1000;
// Two tabs refreshing at once both send the same token; the loser should just retry, not be treated as theft.
const ROTATED_TOKEN_GRACE_MS = 10_000;

export interface IssuedSession {
  accessToken: string;
  refreshToken: string;
  rememberMe: boolean;
  refreshExpiresAt: Date;
}

@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  async start(
    user: AuthenticatedUser,
    rememberMe: boolean,
  ): Promise<IssuedSession> {
    const refreshToken = generateOpaqueToken();
    const refreshExpiresAt = this.refreshExpiry(rememberMe);

    await this.prisma.session.create({
      data: {
        userId: user.id,
        refreshTokenHash: hashToken(refreshToken),
        rememberMe,
        expiresAt: refreshExpiresAt,
      },
    });

    return {
      accessToken: await this.signAccessToken(user),
      refreshToken,
      rememberMe,
      refreshExpiresAt,
    };
  }

  async rotate(refreshToken: string): Promise<IssuedSession> {
    const session = await this.prisma.session.findUnique({
      where: { refreshTokenHash: hashToken(refreshToken) },
      select: {
        id: true,
        userId: true,
        rememberMe: true,
        expiresAt: true,
        revokedAt: true,
        user: { select: { role: true } },
      },
    });

    if (!session) throw new UnauthorizedException();
    if (session.revokedAt) {
      await this.handleRotatedTokenReuse(session.userId, session.revokedAt);
      throw new UnauthorizedException();
    }
    if (session.expiresAt <= new Date()) throw new UnauthorizedException();

    const nextRefreshToken = generateOpaqueToken();
    const refreshExpiresAt = this.refreshExpiry(session.rememberMe);

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.session.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (count === 0) throw new UnauthorizedException();

      await tx.session.create({
        data: {
          userId: session.userId,
          refreshTokenHash: hashToken(nextRefreshToken),
          rememberMe: session.rememberMe,
          expiresAt: refreshExpiresAt,
        },
      });
    });

    return {
      accessToken: await this.signAccessToken({
        id: session.userId,
        role: session.user.role,
      }),
      refreshToken: nextRefreshToken,
      rememberMe: session.rememberMe,
      refreshExpiresAt,
    };
  }

  async revoke(refreshToken: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { refreshTokenHash: hashToken(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllForUser(
    userId: string,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await db.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  // An already-rotated token showing up after the grace window means someone else holds a copy.
  private async handleRotatedTokenReuse(userId: string, revokedAt: Date) {
    if (Date.now() - revokedAt.getTime() <= ROTATED_TOKEN_GRACE_MS) return;
    await this.revokeAllForUser(userId);
  }

  private signAccessToken(user: AuthenticatedUser): Promise<string> {
    const payload: AccessTokenPayload = { sub: user.id, role: user.role };
    return this.jwtService.signAsync(payload, {
      audience: ACCESS_TOKEN_AUDIENCE,
      expiresIn:
        this.config.get('JWT_ACCESS_TTL_MINUTES', { infer: true }) * 60,
    });
  }

  private refreshExpiry(rememberMe: boolean): Date {
    const days = this.config.get(
      rememberMe
        ? 'REFRESH_TOKEN_REMEMBER_ME_TTL_DAYS'
        : 'REFRESH_TOKEN_TTL_DAYS',
      { infer: true },
    );
    return new Date(Date.now() + days * DAY_MS);
  }
}

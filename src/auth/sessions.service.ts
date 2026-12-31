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
// How long an already-rotated refresh token is still accepted as a retry rather than treated as theft.
const ROTATED_TOKEN_GRACE_MS = 10_000;
const MAX_REPLACEMENT_CHAIN = 5;

const ROTATABLE_SESSION = {
  id: true,
  userId: true,
  rememberMe: true,
  expiresAt: true,
  revokedAt: true,
  replacedById: true,
  user: { select: { role: true, suspendedAt: true } },
} satisfies Prisma.SessionSelect;

type RotatableSession = Prisma.SessionGetPayload<{
  select: typeof ROTATABLE_SESSION;
}>;

class SessionAlreadyReplaced extends Error {}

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
    const refreshTokenHash = hashToken(refreshToken);

    // A second attempt covers losing a race to a parallel refresh: by then the winner's replacement is visible.
    for (let attempt = 0; attempt < 2; attempt++) {
      const presented = await this.prisma.session.findUnique({
        where: { refreshTokenHash },
        select: ROTATABLE_SESSION,
      });
      // Also stops a session that was started while its account was being suspended.
      if (!presented || presented.user.suspendedAt) {
        throw new UnauthorizedException();
      }

      const current = presented.revokedAt
        ? await this.resolveRotatedSession(presented)
        : presented;
      if (current.expiresAt <= new Date()) throw new UnauthorizedException();

      const issued = await this.replace(current);
      if (issued) return issued;
    }
    throw new UnauthorizedException();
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

  // The browser can lose a rotation's response (a reload or navigation aborts the request after the server has
  // committed it) and send the old token again. Within the grace window that is treated as a retry and answered from
  // the newest session in the chain; after it, an already-rotated token means someone else holds a copy.
  private async resolveRotatedSession(
    session: RotatableSession,
  ): Promise<RotatableSession> {
    const revokedAt = session.revokedAt as Date;
    if (Date.now() - revokedAt.getTime() > ROTATED_TOKEN_GRACE_MS) {
      await this.revokeAllForUser(session.userId);
      throw new UnauthorizedException();
    }

    let current = session;
    for (
      let depth = 0;
      depth < MAX_REPLACEMENT_CHAIN && current.replacedById;
      depth++
    ) {
      const next = await this.prisma.session.findUnique({
        where: { id: current.replacedById },
        select: ROTATABLE_SESSION,
      });
      if (!next) break;
      if (!next.revokedAt) return next;
      current = next;
    }
    // Revoked by logout or a forced sign-out rather than rotation, or the chain ended in one.
    throw new UnauthorizedException();
  }

  /** Revokes the session in favour of a new one, or returns null if a parallel refresh already replaced it. */
  private async replace(
    session: RotatableSession,
  ): Promise<IssuedSession | null> {
    const nextRefreshToken = generateOpaqueToken();
    const refreshExpiresAt = this.refreshExpiry(session.rememberMe);

    const replaced = await this.prisma
      .$transaction(async (tx) => {
        const next = await tx.session.create({
          data: {
            userId: session.userId,
            refreshTokenHash: hashToken(nextRefreshToken),
            rememberMe: session.rememberMe,
            expiresAt: refreshExpiresAt,
          },
          select: { id: true },
        });
        const { count } = await tx.session.updateMany({
          where: { id: session.id, revokedAt: null },
          data: { revokedAt: new Date(), replacedById: next.id },
        });
        // Throwing rolls back the session created above.
        if (count === 0) throw new SessionAlreadyReplaced();
        return true;
      })
      .catch((error: unknown) => {
        if (error instanceof SessionAlreadyReplaced) return false;
        throw error;
      });
    if (!replaced) return null;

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

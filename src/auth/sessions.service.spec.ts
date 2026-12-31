import { randomUUID } from 'node:crypto';

import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';

import { hashToken } from '../common/crypto/tokens';
import type { EnvironmentVariables } from '../config/environment';
import type { PrismaService } from '../prisma/prisma.service';

// These import @nestjs/config, which Jest cannot load as ESM; the tests pass fakes instead.
jest.mock('@nestjs/config', () => ({ ConfigService: class {} }));
jest.mock('@nestjs/jwt', () => ({ JwtService: class {} }));
jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));
import { SessionsService } from './sessions.service';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const DAY_MS = 24 * 60 * 60 * 1000;

interface SessionRow {
  id: string;
  userId: string;
  refreshTokenHash: string;
  rememberMe: boolean;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedById: string | null;
}

/** Just enough of Prisma for SessionsService, with transactions that roll back on throw. */
class FakeSessionStore {
  rows: SessionRow[] = [];
  suspendedAt: Date | null = null;

  readonly session = {
    findUnique: ({
      where,
    }: {
      where: { id?: string; refreshTokenHash?: string };
    }) => {
      const row = this.rows.find((candidate) =>
        where.id
          ? candidate.id === where.id
          : candidate.refreshTokenHash === where.refreshTokenHash,
      );
      return Promise.resolve(
        row
          ? {
              ...row,
              user: { role: 'CLIENT', suspendedAt: this.suspendedAt },
            }
          : null,
      );
    },
    create: ({
      data,
    }: {
      data: Omit<SessionRow, 'id' | 'revokedAt' | 'replacedById'>;
    }) => {
      const row = {
        ...data,
        id: randomUUID(),
        revokedAt: null,
        replacedById: null,
      };
      this.rows.push(row);
      return Promise.resolve({ id: row.id });
    },
    updateMany: ({
      where,
      data,
    }: {
      where: {
        id?: string;
        userId?: string;
        revokedAt: null;
        refreshTokenHash?: string;
      };
      data: Partial<SessionRow>;
    }) => {
      const matches = this.rows.filter(
        (row) =>
          row.revokedAt === null &&
          (!where.id || row.id === where.id) &&
          (!where.userId || row.userId === where.userId) &&
          (!where.refreshTokenHash ||
            row.refreshTokenHash === where.refreshTokenHash),
      );
      matches.forEach((row) => Object.assign(row, data));
      return Promise.resolve({ count: matches.length });
    },
  };

  // Rolls back only the rows this transaction inserted, so an interleaved transaction's commit survives, as in Postgres.
  async $transaction<T>(
    work: (tx: Pick<this, 'session'>) => Promise<T>,
  ): Promise<T> {
    const inserted = new Set<string>();
    const tx = {
      session: {
        ...this.session,
        create: async (args: Parameters<typeof this.session.create>[0]) => {
          const created = await this.session.create(args);
          inserted.add(created.id);
          return created;
        },
      },
    };
    try {
      return await work(tx);
    } catch (error) {
      this.rows = this.rows.filter((row) => !inserted.has(row.id));
      throw error;
    }
  }

  byToken(token: string) {
    return this.rows.find((row) => row.refreshTokenHash === hashToken(token));
  }

  live() {
    return this.rows.filter((row) => row.revokedAt === null);
  }
}

const config = {
  get: (key: keyof EnvironmentVariables) =>
    ({
      JWT_ACCESS_TTL_MINUTES: 15,
      REFRESH_TOKEN_TTL_DAYS: 7,
      REFRESH_TOKEN_REMEMBER_ME_TTL_DAYS: 30,
    })[key as string],
} as unknown as ConfigService<EnvironmentVariables, true>;

const jwt = {
  signAsync: () => Promise.resolve('access-token'),
} as unknown as JwtService;

describe('SessionsService.rotate', () => {
  let store: FakeSessionStore;
  let sessions: SessionsService;
  let token: string;

  beforeEach(async () => {
    store = new FakeSessionStore();
    sessions = new SessionsService(
      store as unknown as PrismaService,
      jwt,
      config,
    );
    ({ refreshToken: token } = await sessions.start(
      { id: USER_ID, role: 'CLIENT' },
      false,
    ));
  });

  afterEach(() => jest.useRealTimers());

  it('replaces the session and links the old one to its replacement', async () => {
    const issued = await sessions.rotate(token);

    const next = store.byToken(issued.refreshToken);
    expect(store.byToken(token)).toMatchObject({ replacedById: next?.id });
    expect(store.live()).toEqual([next]);
  });

  it('answers a lost rotation retried within the grace window from the newest session', async () => {
    const lost = await sessions.rotate(token);

    const retried = await sessions.rotate(token);

    expect(retried.refreshToken).not.toBe(lost.refreshToken);
    expect(store.live()).toEqual([store.byToken(retried.refreshToken)]);
  });

  it('follows a chain of replacements to the session still in use', async () => {
    const first = await sessions.rotate(token);
    await sessions.rotate(first.refreshToken);

    const retried = await sessions.rotate(token);

    expect(store.live()).toEqual([store.byToken(retried.refreshToken)]);
  });

  it('treats a rotated token after the grace window as theft and signs the user out everywhere', async () => {
    jest.useFakeTimers({ now: Date.now() });
    await sessions.rotate(token);
    jest.setSystemTime(Date.now() + 11_000);

    await expect(sessions.rotate(token)).rejects.toThrow(UnauthorizedException);
    expect(store.live()).toEqual([]);
  });

  it('rejects a logged-out token even within the grace window', async () => {
    await sessions.revoke(token);

    await expect(sessions.rotate(token)).rejects.toThrow(UnauthorizedException);
    expect(store.live()).toEqual([]);
  });

  it('rejects a retry when the newest session was signed out', async () => {
    const issued = await sessions.rotate(token);
    await sessions.revoke(issued.refreshToken);

    await expect(sessions.rotate(token)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects a live session once its account is suspended', async () => {
    store.suspendedAt = new Date();

    await expect(sessions.rotate(token)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects an expired session', async () => {
    const row = store.byToken(token);
    if (row) row.expiresAt = new Date(Date.now() - DAY_MS);

    await expect(sessions.rotate(token)).rejects.toThrow(UnauthorizedException);
  });

  it('lets two parallel refreshes of the same token both succeed', async () => {
    const [a, b] = await Promise.all([
      sessions.rotate(token),
      sessions.rotate(token),
    ]);

    expect(a.refreshToken).not.toBe(b.refreshToken);
    expect(store.live()).toHaveLength(1);
    expect(
      store.rows.every((row) => row.revokedAt === null || row.replacedById),
    ).toBe(true);
  });
});

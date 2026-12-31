import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';

import { Role } from '../generated/prisma/enums';
import type { PrismaService } from '../prisma/prisma.service';

// These import @nestjs/config, which Jest cannot load as ESM; the tests pass fakes instead.
jest.mock('@nestjs/config', () => ({ ConfigService: class {} }));
jest.mock('@nestjs/jwt', () => ({ JwtService: class {} }));
jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../prisma/prisma-errors', () => ({
  isUniqueConstraintError: () => false,
}));
jest.mock('../notifications/notification-templates', () => ({
  notificationTemplates: {},
}));
jest.mock('./sessions.service', () => ({ SessionsService: class {} }));
import { AuthService } from './auth.service';
import type { SessionsService } from './sessions.service';

const EMAIL = 'client@example.com';
const PASSWORD = 'correct-horse-battery';

async function buildService(role: Role, suspendedAt: Date | null = null) {
  const user = {
    id: 'user-1',
    email: EMAIL,
    role,
    suspendedAt,
    passwordHash: await argon2.hash(PASSWORD),
  };
  const prisma = {
    user: {
      findUnique: ({ where }: { where: { email: string } }) =>
        Promise.resolve(where.email === EMAIL ? user : null),
    },
  } as unknown as PrismaService;
  const start = jest.fn().mockResolvedValue({ accessToken: 'a' });
  const sessions = { start } as unknown as SessionsService;
  const service = new AuthService(prisma, sessions);
  return { service, start };
}

describe('AuthService.login role check', () => {
  it('refuses a client account on the professional tab with a permission message', async () => {
    const { service, start } = await buildService(Role.CLIENT);

    const attempt = service.login({
      email: EMAIL,
      password: PASSWORD,
      rememberMe: false,
      role: Role.PROFESSIONAL,
    });

    await expect(attempt).rejects.toThrow(ForbiddenException);
    await expect(attempt).rejects.toThrow(
      'Your account does not have permission to access the professional dashboard.',
    );
    expect(start).not.toHaveBeenCalled();
  });

  it('refuses a professional account on the client tab', async () => {
    const { service } = await buildService(Role.PROFESSIONAL);

    await expect(
      service.login({
        email: EMAIL,
        password: PASSWORD,
        rememberMe: false,
        role: Role.CLIENT,
      }),
    ).rejects.toThrow(
      'Your account does not have permission to access the client dashboard.',
    );
  });

  it('refuses a client account on the admin sign-in', async () => {
    const { service, start } = await buildService(Role.CLIENT);

    await expect(
      service.login({
        email: EMAIL,
        password: PASSWORD,
        rememberMe: false,
        role: Role.ADMIN,
      }),
    ).rejects.toThrow(
      'Your account does not have permission to access the admin dashboard.',
    );
    expect(start).not.toHaveBeenCalled();
  });

  it('refuses an admin account on the client tab', async () => {
    const { service } = await buildService(Role.ADMIN);

    await expect(
      service.login({
        email: EMAIL,
        password: PASSWORD,
        rememberMe: false,
        role: Role.CLIENT,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('still says invalid credentials for a wrong password, whatever the tab', async () => {
    const { service } = await buildService(Role.CLIENT);

    await expect(
      service.login({
        email: EMAIL,
        password: 'wrong-password',
        rememberMe: false,
        role: Role.PROFESSIONAL,
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('refuses a suspended account, but only once the password is right', async () => {
    const { service, start } = await buildService(Role.CLIENT, new Date());
    const attempt = { email: EMAIL, rememberMe: false, role: Role.CLIENT };

    await expect(
      service.login({ ...attempt, password: PASSWORD }),
    ).rejects.toThrow('Your account is suspended.');
    await expect(
      service.login({ ...attempt, password: 'wrong-password' }),
    ).rejects.toThrow(UnauthorizedException);
    expect(start).not.toHaveBeenCalled();
  });

  it('signs in when the tab matches the account', async () => {
    const { service, start } = await buildService(Role.CLIENT);

    await service.login({
      email: EMAIL,
      password: PASSWORD,
      rememberMe: false,
      role: Role.CLIENT,
    });

    expect(start).toHaveBeenCalledWith(
      { id: 'user-1', role: Role.CLIENT },
      false,
    );
  });
});

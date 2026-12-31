import { NotFoundException } from '@nestjs/common';

import type { SessionsService } from '../auth/sessions.service';
import type { PrismaService } from '../prisma/prisma.service';
import { AdminUsersService } from './admin-users.service';

// The real services import @nestjs/config, which Jest cannot load as ESM; these tests pass fakes instead.
jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../auth/sessions.service', () => ({ SessionsService: class {} }));

const USER_ID = '6f1c9a52-4a1f-4c9f-9d55-6a1c2f3e4b5a';
const NOW = new Date('2026-12-31T12:00:00Z');

describe('AdminUsersService.setSuspension', () => {
  const updateMany = jest.fn();
  const count = jest.fn();
  const revokeAllForUser = jest.fn();
  const tx = { user: { updateMany, count } };
  const service = new AdminUsersService(
    {
      $transaction: (work: (client: typeof tx) => Promise<unknown>) => work(tx),
    } as unknown as PrismaService,
    { revokeAllForUser } as unknown as SessionsService,
  );

  beforeEach(() => jest.resetAllMocks());

  it('suspends clients and professionals only, and signs them out everywhere', async () => {
    updateMany.mockResolvedValue({ count: 1 });

    await service.setSuspension(USER_ID, true, NOW);

    expect(updateMany).toHaveBeenCalledWith({
      where: {
        id: USER_ID,
        role: { in: ['CLIENT', 'PROFESSIONAL'] },
        suspendedAt: null,
      },
      data: { suspendedAt: NOW },
    });
    expect(revokeAllForUser).toHaveBeenCalledWith(USER_ID, tx);
  });

  it('reactivates without touching sessions', async () => {
    updateMany.mockResolvedValue({ count: 1 });

    await service.setSuspension(USER_ID, false, NOW);

    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { suspendedAt: null } }),
    );
    expect(revokeAllForUser).not.toHaveBeenCalled();
  });

  it('changes nothing when repeated, so the first suspension date is kept', async () => {
    updateMany.mockResolvedValue({ count: 0 });
    count.mockResolvedValue(1);

    await service.setSuspension(USER_ID, true, NOW);

    expect(revokeAllForUser).not.toHaveBeenCalled();
  });

  it('404s for an unknown account or an admin', async () => {
    updateMany.mockResolvedValue({ count: 0 });
    count.mockResolvedValue(0);

    await expect(
      service.setSuspension(USER_ID, true, NOW),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

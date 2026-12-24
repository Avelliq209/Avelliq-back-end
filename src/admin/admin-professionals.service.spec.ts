import { NotFoundException } from '@nestjs/common';

import type { NotificationsService } from '../notifications/notifications.service';
import type { PrismaService } from '../prisma/prisma.service';
import { AdminProfessionalsService } from './admin-professionals.service';

// The real services import @nestjs/config, which Jest cannot load as ESM; these tests pass fakes instead.
jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../notifications/notifications.service', () => ({
  NotificationsService: class {},
}));

const USER_ID = '6f1c9a52-4a1f-4c9f-9d55-6a1c2f3e4b5a';

describe('AdminProfessionalsService.decideApplication', () => {
  const updateMany = jest.fn();
  const count = jest.fn();
  const notify = jest.fn();
  const tx = { professionalProfile: { updateMany, count } };
  const service = new AdminProfessionalsService(
    {
      $transaction: (work: (client: typeof tx) => Promise<unknown>) => work(tx),
    } as unknown as PrismaService,
    { notify } as unknown as NotificationsService,
  );

  beforeEach(() => jest.resetAllMocks());

  it.each([
    ['approved', 'APPROVED', 'Application approved'],
    ['rejected', 'REJECTED', 'Application not approved'],
  ] as const)(
    'stores an %s application and tells the professional',
    async (decision, status, title) => {
      updateMany.mockResolvedValue({ count: 1 });

      await service.decideApplication(USER_ID, decision);

      expect(updateMany).toHaveBeenCalledWith({
        where: { userId: USER_ID, applicationStatus: { not: status } },
        data: { applicationStatus: status },
      });
      expect(notify).toHaveBeenCalledWith(
        [expect.objectContaining({ userId: USER_ID, title })],
        tx,
      );
    },
  );

  it('does not notify again when the decision is repeated', async () => {
    updateMany.mockResolvedValue({ count: 0 });
    count.mockResolvedValue(1);

    await service.decideApplication(USER_ID, 'approved');

    expect(notify).not.toHaveBeenCalled();
  });

  it('404s when there is no such professional', async () => {
    updateMany.mockResolvedValue({ count: 0 });
    count.mockResolvedValue(0);

    await expect(
      service.decideApplication(USER_ID, 'approved'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(notify).not.toHaveBeenCalled();
  });
});

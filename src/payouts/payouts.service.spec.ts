import type { ConfigService } from '@nestjs/config';

import type { EnvironmentVariables } from '../config/environment';
import type { NotificationsService } from '../notifications/notifications.service';
import type { StripeService } from '../payments/stripe.service';
import type { PrismaService } from '../prisma/prisma.service';
import { payoutAccountStatus } from './payout-account';
import { PayoutsService } from './payouts.service';

// The real services import @nestjs/config, which Jest cannot load as ESM; these tests pass fakes instead.
jest.mock('@nestjs/config', () => ({ ConfigService: class {} }));
jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../payments/stripe.service', () => ({ StripeService: class {} }));
jest.mock('../notifications/notifications.service', () => ({
  NotificationsService: class {},
}));

const NOW = new Date('2026-12-31T12:00:00Z');
const USER_ID = 'pro-1';
const ACCOUNT_ID = 'acct_1';

type AccountState = Parameters<typeof payoutAccountStatus>[0];

const account = (transfers: string, payouts?: string, entries: object[] = []) =>
  ({
    configuration: {
      recipient: {
        capabilities: {
          stripe_balance: {
            stripe_transfers: { status: transfers },
            ...(payouts && { payouts: { status: payouts } }),
          },
        },
      },
    },
    requirements: { entries },
  }) as unknown as AccountState;

const requirement = (from: string, status: string) => ({
  awaiting_action_from: from,
  minimum_deadline: { status },
});

const booking = (id: string) => ({
  id,
  reference: `AV-${id}`,
  professionalId: USER_ID,
  paymentIntentId: `pi_${id}`,
  careAmountCents: 9_000,
  startsAt: new Date('2026-12-29T15:00:00Z'),
  timeZone: 'America/Chicago',
});

describe('payoutAccountStatus', () => {
  it.each([
    ['ready', account('active', 'active')],
    ['ready', account('active')],
    [
      'incomplete',
      account('active', 'restricted', [requirement('user', 'currently_due')]),
    ],
    [
      'in-review',
      account('pending', 'pending', [requirement('stripe', 'currently_due')]),
    ],
    [
      'in-review',
      account('pending', undefined, [requirement('user', 'eventually_due')]),
    ],
    ['rejected', account('rejected', 'rejected')],
  ])('is %s', (status, state) => {
    expect(payoutAccountStatus(state)).toBe(status);
  });
});

describe('PayoutsService', () => {
  const prisma = {
    payoutAccount: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
    booking: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
      aggregate: jest.fn(),
    },
    user: { findUniqueOrThrow: jest.fn() },
    $transaction: jest.fn(),
  };
  const stripe = {
    v2: {
      core: {
        accounts: { retrieve: jest.fn(), create: jest.fn() },
        accountLinks: { create: jest.fn() },
      },
    },
    paymentIntents: { retrieve: jest.fn() },
    transfers: { list: jest.fn(), create: jest.fn() },
  };
  const notify = jest.fn();
  const service = new PayoutsService(
    prisma as unknown as PrismaService,
    { client: stripe } as unknown as StripeService,
    { notify } as unknown as NotificationsService,
    { get: () => 'http://localhost:3000' } as unknown as ConfigService<
      EnvironmentVariables,
      true
    >,
  );
  const charge = {
    id: 'ch_1',
    disputed: false,
    amount_refunded: 0,
    transfer_group: null as string | null,
  };

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(service['logger'], 'error').mockImplementation();
    jest.spyOn(service['logger'], 'warn').mockImplementation();
    prisma.$transaction.mockImplementation(
      (work: (tx: typeof prisma) => unknown) => work(prisma),
    );
    prisma.payoutAccount.findMany.mockResolvedValue([
      { userId: USER_ID, stripeAccountId: ACCOUNT_ID },
    ]);
    prisma.booking.findMany.mockResolvedValue([booking('b1')]);
    prisma.booking.updateMany.mockResolvedValue({ count: 1 });
    stripe.v2.core.accounts.retrieve.mockResolvedValue(
      account('active', 'active'),
    );
    stripe.paymentIntents.retrieve.mockResolvedValue({ latest_charge: charge });
    stripe.transfers.create.mockResolvedValue({ id: 'tr_1' });
  });

  describe('payOutDueBookings', () => {
    it('sends the care amount from the original payment and tells the professional', async () => {
      await service.payOutDueBookings(NOW);

      expect(prisma.booking.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            professionalId: USER_ID,
            paidAt: { not: null },
            refundedAt: null,
            paidOutAt: null,
            endsAt: { lte: new Date('2026-12-30T12:00:00Z') },
            paymentIntentId: { not: null },
          },
        }),
      );
      expect(stripe.transfers.create).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 9_000,
          currency: 'usd',
          destination: ACCOUNT_ID,
          source_transaction: 'ch_1',
        }),
        { idempotencyKey: 'payout-b1' },
      );
      expect(prisma.booking.updateMany).toHaveBeenCalledWith({
        where: { id: 'b1', paidOutAt: null },
        data: { paidOutAt: NOW, payoutTransferId: 'tr_1' },
      });
      expect(notify).toHaveBeenCalledWith(
        [expect.objectContaining({ userId: USER_ID, title: 'Payout sent' })],
        prisma,
      );
    });

    it('records an earlier transfer instead of paying again', async () => {
      stripe.paymentIntents.retrieve.mockResolvedValue({
        latest_charge: { ...charge, transfer_group: 'group_pi_b1' },
      });
      stripe.transfers.list.mockResolvedValue({ data: [{ id: 'tr_old' }] });

      await service.payOutDueBookings(NOW);

      expect(stripe.transfers.create).not.toHaveBeenCalled();
      expect(prisma.booking.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { paidOutAt: NOW, payoutTransferId: 'tr_old' },
        }),
      );
    });

    it('notifies once when another server recorded the payout first', async () => {
      prisma.booking.updateMany.mockResolvedValue({ count: 0 });
      await service.payOutDueBookings(NOW);
      expect(notify).not.toHaveBeenCalled();
    });

    it.each([{ disputed: true }, { amount_refunded: 500 }])(
      'holds a payment with %p',
      async (problem) => {
        stripe.paymentIntents.retrieve.mockResolvedValue({
          latest_charge: { ...charge, ...problem },
        });

        await service.payOutDueBookings(NOW);

        expect(stripe.transfers.create).not.toHaveBeenCalled();
        expect(prisma.booking.updateMany).not.toHaveBeenCalled();
      },
    );

    it('waits until the account is ready', async () => {
      stripe.v2.core.accounts.retrieve.mockResolvedValue(account('pending'));
      await service.payOutDueBookings(NOW);
      expect(prisma.booking.findMany).not.toHaveBeenCalled();
    });

    it('carries on after a failed transfer, leaving that booking unpaid', async () => {
      prisma.booking.findMany.mockResolvedValue([booking('b1'), booking('b2')]);
      stripe.transfers.create
        .mockRejectedValueOnce(new Error('Stripe is down'))
        .mockResolvedValueOnce({ id: 'tr_2' });

      await service.payOutDueBookings(NOW);

      expect(prisma.booking.updateMany).toHaveBeenCalledTimes(1);
      expect(prisma.booking.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'b2', paidOutAt: null } }),
      );
    });
  });

  it('shows what is owed before payouts are set up, without calling Stripe', async () => {
    prisma.payoutAccount.findUnique.mockResolvedValue(null);
    prisma.booking.aggregate.mockResolvedValue({
      _sum: { careAmountCents: 12_550 },
    });

    await expect(service.getAccount(USER_ID, NOW)).resolves.toEqual({
      status: 'not-started',
      awaitingPayout: 125.5,
    });
    expect(stripe.v2.core.accounts.retrieve).not.toHaveBeenCalled();
  });

  it('creates one account, then reuses it for later setup pages', async () => {
    stripe.v2.core.accountLinks.create.mockResolvedValue({ url: 'https://s' });
    stripe.v2.core.accounts.create.mockResolvedValue({ id: ACCOUNT_ID });
    prisma.user.findUniqueOrThrow.mockResolvedValue({
      email: 'ada@example.com',
      professionalProfile: { firstName: 'Ada', lastName: 'Obi' },
    });
    prisma.payoutAccount.upsert.mockResolvedValue({
      stripeAccountId: ACCOUNT_ID,
    });
    prisma.payoutAccount.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ stripeAccountId: ACCOUNT_ID });

    await service.openSetupPage(USER_ID);
    await service.openSetupPage(USER_ID);

    expect(stripe.v2.core.accounts.create).toHaveBeenCalledTimes(1);
    expect(stripe.v2.core.accounts.create).toHaveBeenCalledWith(
      expect.objectContaining({
        display_name: 'Ada Obi',
        dashboard: 'express',
      }),
      { idempotencyKey: `payout-account-${USER_ID}` },
    );
    expect(stripe.v2.core.accountLinks.create).toHaveBeenCalledTimes(2);
  });
});

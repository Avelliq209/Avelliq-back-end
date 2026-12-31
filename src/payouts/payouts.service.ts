import {
  BadGatewayException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';

import type { EnvironmentVariables } from '../config/environment';
import type { Prisma } from '../generated/prisma/client';
import {
  formatBookingDate,
  notificationTemplates,
} from '../notifications/notification-templates';
import { NotificationsService } from '../notifications/notifications.service';
import { StripeService } from '../payments/stripe.service';
import { PrismaService } from '../prisma/prisma.service';
import type { PayoutAccountDto, PayoutPageDto } from './dto/payout.dto';
import { payoutAccountStatus } from './payout-account';

const HOUR_MS = 3_600_000;
/** Leaves time to hear about a problem before the money leaves Avelliq. */
export const PAYOUT_HOLD_HOURS = 24;

const EARNINGS_PATH = '/professional/earnings';
const UNAVAILABLE_MESSAGE =
  'We could not reach our payout provider. Please try again.';

/** Earned once the care has ended, late cancellations included; see earningBookingsWhere in EarningsService. */
const unpaidEarningsWhere = (endedBy: Date) =>
  ({
    paidAt: { not: null },
    refundedAt: null,
    paidOutAt: null,
    endsAt: { lte: endedBy },
  }) satisfies Prisma.BookingWhereInput;

const PAYOUT_BOOKING_SELECT = {
  id: true,
  reference: true,
  professionalId: true,
  paymentIntentId: true,
  careAmountCents: true,
  startsAt: true,
  timeZone: true,
} satisfies Prisma.BookingSelect;

type PayoutBooking = Prisma.BookingGetPayload<{
  select: typeof PAYOUT_BOOKING_SELECT;
}>;

@Injectable()
export class PayoutsService {
  private readonly logger = new Logger(PayoutsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  /** Reads the account from Stripe, so finished setup shows at once and nothing depends on webhooks. */
  async getAccount(
    userId: string,
    now = new Date(),
  ): Promise<PayoutAccountDto> {
    const [accountId, { _sum }] = await Promise.all([
      this.findAccountId(userId),
      this.prisma.booking.aggregate({
        where: { ...unpaidEarningsWhere(now), professionalId: userId },
        _sum: { careAmountCents: true },
      }),
    ]);

    return {
      status: accountId
        ? await this.callStripe(() => this.fetchStatus(accountId))
        : 'not-started',
      awaitingPayout: (_sum.careAmountCents ?? 0) / 100,
    };
  }

  /** Stripe collects the identity and bank details on its own page; Avelliq never sees them. */
  async openSetupPage(userId: string): Promise<PayoutPageDto> {
    const existing = await this.findAccountId(userId);
    return this.callStripe(async () => {
      const account = existing ?? (await this.createAccount(userId));
      const { url } = await this.stripe.client.v2.core.accountLinks.create({
        account,
        use_case: {
          type: 'account_onboarding',
          account_onboarding: {
            collection_options: { fields: 'eventually_due' },
            // An expired link returns to the page too, where the button makes a new one.
            refresh_url: this.earningsUrl,
            return_url: this.earningsUrl,
          },
        },
      });
      return { url };
    });
  }

  /** Stripe's dashboard, where professionals follow their payouts and change their bank account. */
  async openDashboard(userId: string): Promise<PayoutPageDto> {
    const accountId = await this.findAccountId(userId);
    if (!accountId) {
      throw new NotFoundException('Set up payouts first.');
    }
    return this.callStripe(async () => {
      const { url } = await this.stripe.client.v2.core.accountLinks.create({
        account: accountId,
        use_case: {
          type: 'account_dashboard',
          account_dashboard: { refresh_url: this.earningsUrl },
        },
      });
      return { url };
    });
  }

  /**
   * Sends every payout that is due. Suspended professionals are paid once they are reactivated.
   * One failure never stops the rest; whatever is left is tried again on the next run.
   */
  async payOutDueBookings(now = new Date()): Promise<void> {
    const accounts = await this.prisma.payoutAccount.findMany({
      where: {
        user: {
          suspendedAt: null,
          professionalBookings: { some: this.dueWhere(now) },
        },
      },
      select: { userId: true, stripeAccountId: true },
    });

    for (const { userId, stripeAccountId } of accounts) {
      try {
        if ((await this.fetchStatus(stripeAccountId)) !== 'ready') continue;
      } catch (error) {
        this.logger.error(`Checking payout account ${stripeAccountId}`, error);
        continue;
      }

      const bookings = await this.prisma.booking.findMany({
        where: { ...this.dueWhere(now), professionalId: userId },
        orderBy: { endsAt: 'asc' },
        select: PAYOUT_BOOKING_SELECT,
      });
      for (const booking of bookings) {
        try {
          await this.payOut(booking, stripeAccountId, now);
        } catch (error) {
          this.logger.error(`Paying out booking ${booking.reference}`, error);
        }
      }
    }
  }

  private dueWhere(now: Date) {
    return {
      ...unpaidEarningsWhere(
        new Date(now.getTime() - PAYOUT_HOLD_HOURS * HOUR_MS),
      ),
      paymentIntentId: { not: null },
    } satisfies Prisma.BookingWhereInput;
  }

  private async payOut(
    booking: PayoutBooking,
    destination: string,
    now: Date,
  ): Promise<void> {
    const transfer = await this.findOrCreateTransfer(booking, destination);
    if (!transfer) return;

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.booking.updateMany({
        where: { id: booking.id, paidOutAt: null },
        data: { paidOutAt: now, payoutTransferId: transfer.id },
      });
      if (count === 0) return;

      await this.notifications.notify(
        [
          {
            userId: booking.professionalId,
            ...notificationTemplates.payoutSent(
              booking.careAmountCents,
              formatBookingDate(booking.startsAt, booking.timeZone),
            ),
          },
        ],
        tx,
      );
    });
  }

  /**
   * Null when the payment was refunded or disputed on Stripe, which needs a person to look at it.
   * The idempotency key stops two servers paying twice, but Stripe forgets keys in time, so an
   * earlier transfer that was never recorded here is looked up by the group Stripe gave the charge.
   */
  private async findOrCreateTransfer(
    { id, reference, paymentIntentId, careAmountCents }: PayoutBooking,
    destination: string,
  ): Promise<Stripe.Transfer | null> {
    const { client } = this.stripe;
    const { latest_charge: charge } = await client.paymentIntents.retrieve(
      paymentIntentId!,
      { expand: ['latest_charge'] },
    );
    if (!charge || typeof charge === 'string') {
      throw new Error('The payment has no charge to pay out from.');
    }
    if (charge.disputed || charge.amount_refunded > 0) {
      this.logger.warn(
        `Holding the payout for ${reference}: its payment was refunded or disputed on Stripe`,
      );
      return null;
    }

    if (charge.transfer_group) {
      const { data } = await client.transfers.list({
        transfer_group: charge.transfer_group,
        limit: 1,
      });
      if (data.length > 0) return data[0];
    }

    return client.transfers.create(
      {
        amount: careAmountCents,
        currency: 'usd',
        destination,
        source_transaction: charge.id,
        description: `Avelliq booking ${reference}`,
        metadata: { bookingId: id, reference },
      },
      { idempotencyKey: `payout-${id}` },
    );
  }

  private async fetchStatus(accountId: string) {
    return payoutAccountStatus(
      await this.stripe.client.v2.core.accounts.retrieve(accountId, {
        include: ['configuration.recipient', 'requirements'],
      }),
    );
  }

  private async createAccount(userId: string): Promise<string> {
    const { email, professionalProfile } =
      await this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          email: true,
          professionalProfile: { select: { firstName: true, lastName: true } },
        },
      });
    const account = await this.stripe.client.v2.core.accounts.create(
      {
        contact_email: email,
        display_name: professionalProfile
          ? `${professionalProfile.firstName} ${professionalProfile.lastName}`
          : email,
        dashboard: 'express',
        identity: { country: 'us' },
        configuration: {
          recipient: {
            capabilities: {
              stripe_balance: { stripe_transfers: { requested: true } },
            },
          },
        },
        defaults: {
          currency: 'usd',
          // Stripe requires both for accounts that only receive transfers.
          responsibilities: {
            fees_collector: 'application',
            losses_collector: 'application',
          },
          profile: {
            product_description: 'Care services booked through Avelliq',
          },
        },
        metadata: { userId },
      },
      { idempotencyKey: `payout-account-${userId}` },
    );
    const { stripeAccountId } = await this.prisma.payoutAccount.upsert({
      where: { userId },
      create: { userId, stripeAccountId: account.id },
      update: {},
      select: { stripeAccountId: true },
    });
    return stripeAccountId;
  }

  private async findAccountId(userId: string): Promise<string | undefined> {
    const account = await this.prisma.payoutAccount.findUnique({
      where: { userId },
      select: { stripeAccountId: true },
    });
    return account?.stripeAccountId;
  }

  private async callStripe<T>(request: () => Promise<T>): Promise<T> {
    try {
      return await request();
    } catch (error) {
      if (!(error instanceof Stripe.errors.StripeError)) throw error;
      this.logger.error('A Stripe payout request failed', error);
      throw new BadGatewayException(UNAVAILABLE_MESSAGE);
    }
  }

  private get earningsUrl() {
    return new URL(
      EARNINGS_PATH,
      this.config.get('CLIENT_URL', { infer: true }),
    ).toString();
  }
}

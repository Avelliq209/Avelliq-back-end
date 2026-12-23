import {
  BadGatewayException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';

import type { EnvironmentVariables } from '../config/environment';
import type { MembershipPlan } from '../generated/prisma/enums';
import { StripeService } from '../payments/stripe.service';
import { PrismaService } from '../prisma/prisma.service';
import type {
  MembershipDto,
  MembershipPaymentDto,
  StripePageDto,
  SubscriptionDto,
} from './dto/membership.dto';
import { MembershipCatalogService } from './membership-catalog.service';
import { type PaidPlan, planForProduct } from './membership-plans';

const MEMBERSHIP_PATH = '/professional/membership';
const UNAVAILABLE_MESSAGE =
  'We could not reach our payment provider. Please try again.';
/** Past due members keep their plan while Stripe retries the card. */
const MEMBER_STATUSES: Stripe.Subscription.Status[] = ['active', 'past_due'];

const productIdOf = (
  product: string | Stripe.Product | Stripe.DeletedProduct,
) => (typeof product === 'string' ? product : product.id);

const planOf = ({ items }: Stripe.Subscription) =>
  planForProduct(productIdOf(items.data[0].price.product));

interface CurrentSubscription {
  plan: PaidPlan;
  subscription: Stripe.Subscription;
}

@Injectable()
export class MembershipsService {
  private readonly logger = new Logger(MembershipsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    private readonly catalog: MembershipCatalogService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  /** Reads the subscription from Stripe, so a plan bought a moment ago does not wait for the webhook. */
  async getMembership(userId: string): Promise<MembershipDto> {
    const customerId = await this.findCustomerId(userId);
    const current = customerId
      ? await this.callStripe(() => this.syncPlan(customerId))
      : null;

    return current
      ? {
          plan: current.plan,
          subscription: toSubscriptionDto(current.subscription),
        }
      : { plan: 'FREE', subscription: null };
  }

  /** The latest 100 payments, newest first. */
  async listPayments(userId: string): Promise<MembershipPaymentDto[]> {
    const customerId = await this.findCustomerId(userId);
    if (!customerId) return [];

    const invoices = await this.callStripe(() =>
      this.stripe.client.invoices.list({
        customer: customerId,
        status: 'paid',
        limit: 100,
      }),
    );
    return invoices.data
      .filter((invoice) => invoice.amount_paid > 0)
      .map(toPaymentDto);
  }

  /** Paid plans start on Stripe Checkout; members change or cancel theirs on the billing page. */
  async changePlan(
    userId: string,
    plan: MembershipPlan,
  ): Promise<StripePageDto> {
    const customerId = await this.findCustomerId(userId);
    return this.callStripe(async () => {
      const current = customerId ? await this.syncPlan(customerId) : null;
      if (!current) {
        if (plan === 'FREE') throw alreadyOnPlan();
        return this.startCheckout(
          customerId ?? (await this.createCustomer(userId)),
          plan,
        );
      }

      const { subscription } = current;
      const { status } = toSubscriptionDto(subscription);
      // Stripe cannot jump straight to a change while another is pending or a payment is overdue.
      if (status !== 'active' || subscription.schedule) {
        return this.openPortal(customerId!);
      }
      if (plan === current.plan) throw alreadyOnPlan();

      return this.openPortal(
        customerId!,
        plan === 'FREE'
          ? {
              type: 'subscription_cancel',
              subscription_cancel: { subscription: subscription.id },
            }
          : {
              type: 'subscription_update_confirm',
              subscription_update_confirm: {
                subscription: subscription.id,
                items: [
                  {
                    id: subscription.items.data[0].id,
                    price: await this.catalog.getPriceId(plan),
                    quantity: 1,
                  },
                ],
              },
            },
      );
    });
  }

  /** The billing page, where members update their card, or keep a membership they cancelled. */
  async openBillingPage(userId: string): Promise<StripePageDto> {
    const customerId = await this.findCustomerId(userId);
    if (!customerId) {
      throw new ConflictException('Choose a paid plan to set up billing.');
    }
    return this.callStripe(() => this.openPortal(customerId));
  }

  async handleStripeEvent(event: Stripe.Event): Promise<void> {
    if (
      event.type !== 'customer.subscription.created' &&
      event.type !== 'customer.subscription.updated' &&
      event.type !== 'customer.subscription.deleted'
    ) {
      return;
    }
    const { customer } = event.data.object;
    const customerId = typeof customer === 'string' ? customer : customer.id;

    const exists = await this.prisma.membership.count({
      where: { stripeCustomerId: customerId },
    });
    if (exists) await this.syncPlan(customerId);
  }

  /** Always reads the latest state, because Stripe can deliver events late or out of order. */
  private async syncPlan(
    customerId: string,
  ): Promise<CurrentSubscription | null> {
    const { data } = await this.stripe.client.subscriptions.list({
      customer: customerId,
      expand: [
        'data.default_payment_method',
        'data.customer.invoice_settings.default_payment_method',
      ],
    });

    let current: CurrentSubscription | null = null;
    for (const subscription of data) {
      const plan = planOf(subscription);
      if (plan && MEMBER_STATUSES.includes(subscription.status)) {
        current = { plan, subscription };
        break;
      }
    }

    const plan = current?.plan ?? 'FREE';
    await this.prisma.$transaction([
      this.prisma.membership.updateMany({
        where: { stripeCustomerId: customerId },
        data: { plan },
      }),
      this.prisma.professionalProfile.updateMany({
        where: { user: { membership: { stripeCustomerId: customerId } } },
        data: { isFeatured: plan === 'PREMIUM' },
      }),
    ]);
    return current;
  }

  private async startCheckout(
    customerId: string,
    plan: PaidPlan,
  ): Promise<StripePageDto> {
    const { sessions } = this.stripe.client.checkout;
    // Only the newest checkout stays payable, so two open tabs cannot buy two memberships.
    const open = await sessions.list({ customer: customerId, status: 'open' });
    await Promise.all(open.data.map(({ id }) => sessions.expire(id)));

    const session = await sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: await this.catalog.getPriceId(plan), quantity: 1 }],
      allowed_payment_method_types: ['card'],
      success_url: `${this.membershipUrl}?checkout=success`,
      cancel_url: this.membershipUrl,
    });
    return { url: session.url! };
  }

  private async openPortal(
    customerId: string,
    flow?: Stripe.BillingPortal.SessionCreateParams.FlowData,
  ): Promise<StripePageDto> {
    const { url } = await this.stripe.client.billingPortal.sessions.create({
      customer: customerId,
      configuration: await this.catalog.getPortalConfigurationId(),
      return_url: this.membershipUrl,
      ...(flow && {
        flow_data: {
          ...flow,
          after_completion: {
            type: 'redirect',
            redirect: { return_url: this.membershipUrl },
          },
        },
      }),
    });
    return { url };
  }

  private async createCustomer(userId: string): Promise<string> {
    const { email } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { email: true },
    });
    const customer = await this.stripe.client.customers.create(
      { email, metadata: { userId } },
      { idempotencyKey: `membership-customer-${userId}` },
    );
    const { stripeCustomerId } = await this.prisma.membership.upsert({
      where: { userId },
      create: { userId, stripeCustomerId: customer.id },
      update: {},
      select: { stripeCustomerId: true },
    });
    return stripeCustomerId;
  }

  private async findCustomerId(userId: string): Promise<string | undefined> {
    const membership = await this.prisma.membership.findUnique({
      where: { userId },
      select: { stripeCustomerId: true },
    });
    return membership?.stripeCustomerId;
  }

  private async callStripe<T>(request: () => Promise<T>): Promise<T> {
    try {
      return await request();
    } catch (error) {
      if (!(error instanceof Stripe.errors.StripeError)) throw error;
      this.logger.error('A Stripe membership request failed', error);
      throw new BadGatewayException(UNAVAILABLE_MESSAGE);
    }
  }

  private get membershipUrl() {
    return new URL(
      MEMBERSHIP_PATH,
      this.config.get('CLIENT_URL', { infer: true }),
    ).toString();
  }
}

const alreadyOnPlan = () =>
  new ConflictException('You are already on this plan.');

const toIso = (seconds: number) => new Date(seconds * 1000).toISOString();

function toSubscriptionDto(subscription: Stripe.Subscription): SubscriptionDto {
  const { cancel_at, cancel_at_period_end, items, schedule } = subscription;
  const isEnding = cancel_at !== null || cancel_at_period_end;

  return {
    status: isEnding
      ? 'ending'
      : subscription.status === 'past_due'
        ? 'past-due'
        : 'active',
    periodEndsAt: toIso(cancel_at ?? items.data[0].current_period_end),
    hasScheduledChange: schedule !== null,
    paymentMethod: toCard(subscription),
  };
}

/** The subscription's own card, or else the customer's default. */
function toCard({
  default_payment_method,
  customer,
}: Stripe.Subscription): SubscriptionDto['paymentMethod'] {
  const customerDefault =
    typeof customer === 'object' && !customer.deleted
      ? customer.invoice_settings.default_payment_method
      : null;
  const method = default_payment_method ?? customerDefault;
  if (!method || typeof method === 'string' || !method.card) return null;

  const { brand, last4, exp_month, exp_year } = method.card;
  return {
    brand,
    last4,
    expiry: `${String(exp_month).padStart(2, '0')}/${String(exp_year).slice(-2)}`,
  };
}

function toPaymentDto(invoice: Stripe.Invoice): MembershipPaymentDto {
  // An upgrade's invoice also credits the old plan; the largest line is the plan paid for.
  const [line] = invoice.lines.data.toSorted((a, b) => b.amount - a.amount);

  return {
    id: invoice.number ?? invoice.id,
    paidAt: toIso(invoice.status_transitions.paid_at ?? invoice.created),
    plan: planForProduct(line?.pricing?.price_details?.product) ?? 'FREE',
    amount: invoice.amount_paid / 100,
    receiptUrl: invoice.invoice_pdf ?? null,
  };
}

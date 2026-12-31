import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';

import { StripeService } from '../payments/stripe.service';
import { PayoutsService } from './payouts.service';

const RUN_EVERY_MS = 60 * 60 * 1000;
/** Soon after a start, so frequent deploys never keep payouts waiting. */
const FIRST_RUN_MS = 60 * 1000;

/** Safe on several servers at once: PayoutsService never pays the same booking twice. */
@Injectable()
export class PayoutsScheduler
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(PayoutsScheduler.name);
  private timer?: NodeJS.Timeout;
  private isStopped = false;

  constructor(
    private readonly payouts: PayoutsService,
    private readonly stripe: StripeService,
  ) {}

  onApplicationBootstrap() {
    if (this.stripe.isConfigured) this.schedule(FIRST_RUN_MS);
  }

  onApplicationShutdown() {
    this.isStopped = true;
    clearTimeout(this.timer);
  }

  /** Waits for each run to finish before timing the next, so runs never overlap. */
  private schedule(delay: number) {
    this.timer = setTimeout(() => void this.run(), delay);
    this.timer.unref();
  }

  private async run() {
    try {
      await this.payouts.payOutDueBookings();
    } catch (error) {
      this.logger.error('The payout run failed', error);
    }
    if (!this.isStopped) this.schedule(RUN_EVERY_MS);
  }
}

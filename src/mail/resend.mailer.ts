import {
  Injectable,
  ServiceUnavailableException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

import type { EnvironmentVariables } from '../config/environment';
import { Mailer, type MailMessage } from './mailer';

const SEND_TIMEOUT_MS = 10_000;

@Injectable()
export class ResendMailer extends Mailer {
  private readonly logger = new Logger(ResendMailer.name);
  private readonly resend: Resend;
  private readonly from: string;

  constructor(config: ConfigService<EnvironmentVariables, true>) {
    super();
    this.resend = new Resend(config.get('RESEND_API_KEY', { infer: true }));
    this.from = config.get('MAIL_FROM', { infer: true });
  }

  async send({ to, subject, html, text }: MailMessage): Promise<void> {
    const { error } = await this.resend.emails.send(
      { from: this.from, to, subject, html, text },
      { signal: AbortSignal.timeout(SEND_TIMEOUT_MS) },
    );

    if (error) {
      this.logger.error(
        { name: error.name, message: error.message },
        'Email delivery failed',
      );
      throw new ServiceUnavailableException(
        'We could not send the email right now. Please try again shortly.',
      );
    }
  }
}

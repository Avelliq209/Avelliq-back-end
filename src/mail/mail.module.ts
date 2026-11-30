import { Module } from '@nestjs/common';

import { Mailer } from './mailer';
import { ResendMailer } from './resend.mailer';

@Module({
  providers: [{ provide: Mailer, useClass: ResendMailer }],
  exports: [Mailer],
})
export class MailModule {}

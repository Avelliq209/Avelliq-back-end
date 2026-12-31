import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';

import type { EnvironmentVariables } from '../config/environment';
import { MailModule } from '../mail/mail.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthCookiesService } from './auth-cookies.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { EmailVerificationService } from './email-verification.service';
import { PasswordResetService } from './password-reset.service';
import { SessionsService } from './sessions.service';

@Module({
  imports: [
    // Global so the app-wide JwtAuthGuard can verify access tokens.
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>) => ({
        secret: config.get('JWT_ACCESS_SECRET', { infer: true }),
        signOptions: { issuer: 'avelliq-api' },
        verifyOptions: { issuer: 'avelliq-api' },
      }),
    }),
    MailModule,
    NotificationsModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionsService,
    EmailVerificationService,
    PasswordResetService,
    AuthCookiesService,
  ],
  exports: [SessionsService],
})
export class AuthModule {}

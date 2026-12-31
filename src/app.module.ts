import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';

import { AdminModule } from './admin/admin.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { BlockedTimesModule } from './blocked-times/blocked-times.module';
import { BookingsModule } from './bookings/bookings.module';
import { CareRequestsModule } from './care-requests/care-requests.module';
import { ClientProfileModule } from './client-profile/client-profile.module';
import { ConversationsModule } from './conversations/conversations.module';
import { CryptoModule } from './common/crypto/crypto.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { EarningsModule } from './earnings/earnings.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import {
  type EnvironmentVariables,
  validateEnvironment,
} from './config/environment';
import { buildLoggerConfig } from './config/logger.config';
import { HealthModule } from './health/health.module';
import { MembershipsModule } from './memberships/memberships.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PaymentsModule } from './payments/payments.module';
import { PayoutsModule } from './payouts/payouts.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProfessionalsModule } from './professionals/professionals.module';
import { ProfessionalOnboardingModule } from './professional-onboarding/professional-onboarding.module';
import { QuestionnaireModule } from './questionnaire/questionnaire.module';
import { ReviewsModule } from './reviews/reviews.module';
import { SearchModule } from './search/search.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnvironment,
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>) =>
        buildLoggerConfig(config.get('NODE_ENV', { infer: true })),
    }),
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 100 }],
      errorMessage: 'Too many attempts. Please wait a minute and try again.',
    }),
    PrismaModule,
    CryptoModule,
    PaymentsModule,
    HealthModule,
    AuthModule,
    AdminModule,
    BlockedTimesModule,
    BookingsModule,
    CareRequestsModule,
    ClientProfileModule,
    ConversationsModule,
    DashboardModule,
    EarningsModule,
    MembershipsModule,
    NotificationsModule,
    PayoutsModule,
    ProfessionalsModule,
    QuestionnaireModule,
    ProfessionalOnboardingModule,
    ReviewsModule,
    SearchModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}

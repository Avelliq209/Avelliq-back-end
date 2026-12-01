import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';

import type { EnvironmentVariables } from '../config/environment';
import { PrismaClient } from '../generated/prisma/client';

// Opening a connection to Neon costs several round trips (and seconds when the compute is waking from
// autosuspend), so idle connections are kept rather than closed after pg's 10 second default.
const IDLE_CONNECTION_TIMEOUT_MS = 5 * 60 * 1000;
const CONNECTION_TIMEOUT_MS = 20_000;

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(config: ConfigService<EnvironmentVariables, true>) {
    super({
      adapter: new PrismaPg({
        connectionString: config.get('DATABASE_URL', { infer: true }),
        idleTimeoutMillis: IDLE_CONNECTION_TIMEOUT_MS,
        connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
        keepAlive: true,
      }),
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

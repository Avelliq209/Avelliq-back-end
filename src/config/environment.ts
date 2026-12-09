import { plainToInstance } from 'class-transformer';
import {
  IsBase64,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsString,
  IsUrl,
  Matches,
  Max,
  Min,
  MinLength,
  ValidateIf,
  validateSync,
} from 'class-validator';

export enum NodeEnvironment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

export class EnvironmentVariables {
  @IsEnum(NodeEnvironment)
  NODE_ENV: NodeEnvironment;

  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number;

  @IsUrl({ require_tld: false })
  CLIENT_URL: string;

  @IsString()
  @IsNotEmpty()
  DATABASE_URL: string;

  @IsString()
  @MinLength(32)
  JWT_ACCESS_SECRET: string;

  @IsInt()
  @Min(1)
  JWT_ACCESS_TTL_MINUTES: number;

  @IsInt()
  @Min(1)
  REFRESH_TOKEN_TTL_DAYS: number;

  @IsInt()
  @Min(1)
  REFRESH_TOKEN_REMEMBER_ME_TTL_DAYS: number;

  @IsBase64()
  FIELD_ENCRYPTION_KEY: string;

  @IsString()
  @IsNotEmpty()
  RESEND_API_KEY: string;

  @IsString()
  @IsNotEmpty()
  MAIL_FROM: string;

  /** Optional until Stripe is set up; checkout returns 503 without it. */
  @ValidateIf((env: EnvironmentVariables) =>
    // TODO: require the key in production again once we have one:
    // env.NODE_ENV === NodeEnvironment.Production ||
    Boolean(env.STRIPE_SECRET_KEY),
  )
  @Matches(/^(sk|rk)_(test|live)_\w+$/, {
    message: 'STRIPE_SECRET_KEY must be a Stripe secret or restricted key',
  })
  STRIPE_SECRET_KEY?: string;

  @ValidateIf((env: EnvironmentVariables) => Boolean(env.STRIPE_WEBHOOK_SECRET))
  @Matches(/^whsec_\w+$/, {
    message: 'STRIPE_WEBHOOK_SECRET must be a Stripe webhook signing secret',
  })
  STRIPE_WEBHOOK_SECRET?: string;
}

const isLiveStripeKey = (key: string | undefined) =>
  key !== undefined && /^(sk|rk)_live_/.test(key);

export function validateEnvironment(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const environment = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(environment);

  if (errors.length > 0) {
    const problems = errors.flatMap((error) =>
      Object.values(error.constraints ?? {}),
    );
    throw new Error(`Invalid environment:\n- ${problems.join('\n- ')}`);
  }
  if (
    environment.NODE_ENV !== NodeEnvironment.Production &&
    isLiveStripeKey(environment.STRIPE_SECRET_KEY)
  ) {
    throw new Error('Use a Stripe test key outside production.');
  }

  return environment;
}

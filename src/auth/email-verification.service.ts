import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { timingSafeEqual } from 'node:crypto';

import { generateNumericCode, hashToken } from '../common/crypto/tokens';
import type { EnvironmentVariables } from '../config/environment';
import { Mailer } from '../mail/mailer';
import { PrismaService } from '../prisma/prisma.service';
import {
  EMAIL_TAKEN_MESSAGE,
  EMAIL_VERIFICATION_AUDIENCE,
  EMAIL_VERIFICATION_CODE_DIGITS,
  EMAIL_VERIFICATION_CODE_TTL_MS,
  EMAIL_VERIFICATION_MAX_ATTEMPTS,
  EMAIL_VERIFICATION_MAX_CODES_PER_HOUR,
  EMAIL_VERIFICATION_TOKEN_TTL_SECONDS,
} from './auth.constants';
import { buildVerificationCodeEmail } from './auth-emails';

const HOUR_MS = 60 * 60 * 1000;
const INVALID_CODE_MESSAGE = 'That code is invalid or has expired.';

interface EmailVerificationTokenPayload {
  email: string;
}

@Injectable()
export class EmailVerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly mailer: Mailer,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  async sendCode(email: string): Promise<void> {
    const existingUser = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existingUser) throw new ConflictException(EMAIL_TAKEN_MESSAGE);

    // The route throttle is per IP; this cap stops one inbox being flooded from many IPs.
    const recentCodes = await this.prisma.emailVerificationCode.count({
      where: { email, createdAt: { gt: new Date(Date.now() - HOUR_MS) } },
    });
    if (recentCodes >= EMAIL_VERIFICATION_MAX_CODES_PER_HOUR) {
      throw new HttpException(
        'Too many codes requested. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const code = generateNumericCode(EMAIL_VERIFICATION_CODE_DIGITS);
    await this.prisma.emailVerificationCode.create({
      data: {
        email,
        codeHash: hashToken(code),
        expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_CODE_TTL_MS),
      },
    });

    await this.mailer.send(
      buildVerificationCodeEmail(
        email,
        code,
        EMAIL_VERIFICATION_CODE_TTL_MS / 60_000,
        this.config.get('CLIENT_URL', { infer: true }),
      ),
    );
  }

  async verifyCode(email: string, code: string): Promise<string> {
    const latestCode = await this.prisma.emailVerificationCode.findFirst({
      where: { email, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, codeHash: true, attempts: true },
    });

    if (!latestCode || latestCode.attempts >= EMAIL_VERIFICATION_MAX_ATTEMPTS) {
      throw new BadRequestException(INVALID_CODE_MESSAGE);
    }

    if (!this.hashesMatch(latestCode.codeHash, hashToken(code))) {
      await this.prisma.emailVerificationCode.update({
        where: { id: latestCode.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException(INVALID_CODE_MESSAGE);
    }

    await this.prisma.emailVerificationCode.update({
      where: { id: latestCode.id },
      data: { consumedAt: new Date() },
    });

    const payload: EmailVerificationTokenPayload = { email };
    return this.jwtService.signAsync(payload, {
      audience: EMAIL_VERIFICATION_AUDIENCE,
      expiresIn: EMAIL_VERIFICATION_TOKEN_TTL_SECONDS,
    });
  }

  async verifiedEmailFromToken(token: string): Promise<string> {
    try {
      const { email } =
        await this.jwtService.verifyAsync<EmailVerificationTokenPayload>(
          token,
          { audience: EMAIL_VERIFICATION_AUDIENCE },
        );
      return email;
    } catch {
      throw new BadRequestException(
        'Your email verification has expired. Please verify your email again.',
      );
    }
  }

  private hashesMatch(expected: string, actual: string): boolean {
    return timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
  }
}

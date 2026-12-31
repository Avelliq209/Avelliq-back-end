import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';

import type { Prisma } from '../generated/prisma/client';
import { Role } from '../generated/prisma/enums';
import { notificationTemplates } from '../notifications/notification-templates';
import { isUniqueConstraintError } from '../prisma/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { splitFullName } from '../professionals/professional-name';
import { EMAIL_TAKEN_MESSAGE } from './auth.constants';
import type { LoginDto } from './dto/login.dto';
import type { RegisterAccountDto } from './dto/register-account.dto';
import {
  toUserResponse,
  USER_RESPONSE_SELECT,
  type UserResponseDto,
} from './dto/user-response.dto';
import { type IssuedSession, SessionsService } from './sessions.service';

const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password.';
// Like the messages below, shown only after the password checks out.
const SUSPENDED_MESSAGE =
  'Your account is suspended. Contact support if you think this is a mistake.';

// Keyed by the dashboard the person tried to sign in to. Shown only after the password checks
// out, so it reveals nothing to someone without it.
const WRONG_ROLE_MESSAGES: Record<Role, string> = {
  [Role.CLIENT]:
    'Your account does not have permission to access the client dashboard.',
  [Role.PROFESSIONAL]:
    'Your account does not have permission to access the professional dashboard.',
  [Role.AGENCY]:
    'Your account does not have permission to access the agency dashboard.',
  [Role.ADMIN]:
    'Your account does not have permission to access the admin dashboard.',
};

@Injectable()
export class AuthService {
  // Verifying against a throwaway hash when the email is unknown keeps login timing the same either way.
  private readonly unknownUserPasswordHash = argon2.hash(
    randomBytes(16).toString('hex'),
  );

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
  ) {}

  registerClient(dto: RegisterAccountDto): Promise<UserResponseDto> {
    return this.register(Role.CLIENT, dto, {
      clientProfile: { create: { fullName: dto.fullName } },
    });
  }

  registerProfessional(dto: RegisterAccountDto): Promise<UserResponseDto> {
    return this.register(Role.PROFESSIONAL, dto, {
      professionalProfile: { create: splitFullName(dto.fullName) },
    });
  }

  async login(
    dto: LoginDto,
  ): Promise<{ user: UserResponseDto; session: IssuedSession }> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: {
        ...USER_RESPONSE_SELECT,
        passwordHash: true,
        suspendedAt: true,
      },
    });

    const passwordHash =
      user?.passwordHash ?? (await this.unknownUserPasswordHash);
    const isPasswordValid = await argon2.verify(passwordHash, dto.password);
    if (!user || !isPasswordValid) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }
    if (user.role !== dto.role) {
      throw new ForbiddenException(WRONG_ROLE_MESSAGES[dto.role]);
    }
    if (user.suspendedAt) throw new ForbiddenException(SUSPENDED_MESSAGE);

    const session = await this.sessions.start(
      { id: user.id, role: user.role },
      dto.rememberMe,
    );
    return { user: toUserResponse(user), session };
  }

  async getCurrentUser(userId: string): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { ...USER_RESPONSE_SELECT, suspendedAt: true },
    });
    if (!user || user.suspendedAt) throw new UnauthorizedException();
    return toUserResponse(user);
  }

  private async register(
    role: Role,
    dto: RegisterAccountDto,
    profile: Pick<
      Prisma.UserCreateInput,
      'clientProfile' | 'professionalProfile'
    >,
  ): Promise<UserResponseDto> {
    const passwordHash = await argon2.hash(dto.password);
    try {
      const user = await this.prisma.user.create({
        data: {
          email: dto.email,
          passwordHash,
          role,
          termsAcceptedAt: new Date(),
          notifications: { create: notificationTemplates.welcome(role) },
          ...profile,
        },
        select: USER_RESPONSE_SELECT,
      });
      return toUserResponse(user);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(EMAIL_TAKEN_MESSAGE);
      }
      throw error;
    }
  }
}

import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';

import { Role } from '../generated/prisma/enums';
import { notificationTemplates } from '../notifications/notification-templates';
import { isUniqueConstraintError } from '../prisma/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { EMAIL_TAKEN_MESSAGE } from './auth.constants';
import type { LoginDto } from './dto/login.dto';
import type { RegisterClientDto } from './dto/register-client.dto';
import type { RegisterProfessionalDto } from './dto/register-professional.dto';
import {
  toUserResponse,
  USER_RESPONSE_SELECT,
  type UserForResponse,
  type UserResponseDto,
} from './dto/user-response.dto';
import { EmailVerificationService } from './email-verification.service';
import { type IssuedSession, SessionsService } from './sessions.service';

const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password.';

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
    private readonly emailVerification: EmailVerificationService,
  ) {}

  async registerClient(dto: RegisterClientDto): Promise<UserResponseDto> {
    const passwordHash = await argon2.hash(dto.password);

    return this.createUniqueUser(() =>
      this.prisma.user.create({
        data: {
          email: dto.email,
          passwordHash,
          role: Role.CLIENT,
          termsAcceptedAt: new Date(),
          notifications: { create: notificationTemplates.welcome(Role.CLIENT) },
          clientProfile: {
            create: {
              fullName: dto.fullName,
              phoneNumber: dto.phoneNumber,
              city: dto.city,
              homeAddress: dto.homeAddress,
            },
          },
        },
        select: USER_RESPONSE_SELECT,
      }),
    );
  }

  async registerProfessional(
    dto: RegisterProfessionalDto,
  ): Promise<UserResponseDto> {
    const email = await this.emailVerification.verifiedEmailFromToken(
      dto.emailVerificationToken,
    );
    const passwordHash = await argon2.hash(dto.password);
    const now = new Date();

    return this.createUniqueUser(() =>
      this.prisma.user.create({
        data: {
          email,
          passwordHash,
          role: Role.PROFESSIONAL,
          emailVerifiedAt: now,
          termsAcceptedAt: now,
          notifications: {
            create: notificationTemplates.welcome(Role.PROFESSIONAL),
          },
          professionalProfile: {
            create: {
              firstName: dto.firstName,
              lastName: dto.lastName,
              phoneNumber: dto.phoneNumber,
              dateOfBirth: new Date(`${dto.dateOfBirth}T00:00:00Z`),
              city: dto.city,
              state: dto.state,
              homeAddress: dto.homeAddress,
              zipCode: dto.zipCode,
              serviceCategory: dto.serviceCategory,
              yearsOfExperience: dto.yearsOfExperience,
              availability: dto.availability,
              certifications: dto.certifications,
              backgroundCheckConsentAt: now,
            },
          },
        },
        select: USER_RESPONSE_SELECT,
      }),
    );
  }

  async login(
    dto: LoginDto,
  ): Promise<{ user: UserResponseDto; session: IssuedSession }> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { ...USER_RESPONSE_SELECT, passwordHash: true },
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

    const session = await this.sessions.start(
      { id: user.id, role: user.role },
      dto.rememberMe,
    );
    return { user: toUserResponse(user), session };
  }

  async getCurrentUser(userId: string): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: USER_RESPONSE_SELECT,
    });
    if (!user) throw new UnauthorizedException();
    return toUserResponse(user);
  }

  private async createUniqueUser(
    create: () => Promise<UserForResponse>,
  ): Promise<UserResponseDto> {
    try {
      return toUserResponse(await create());
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(EMAIL_TAKEN_MESSAGE);
      }
      throw error;
    }
  }
}

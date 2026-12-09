import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';

import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { AuthCookiesService } from './auth-cookies.service';
import { AuthService } from './auth.service';
import {
  EmailDto,
  EmailVerificationTokenResponseDto,
  VerifyEmailCodeDto,
} from './dto/email.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterClientDto } from './dto/register-client.dto';
import { RegisterProfessionalDto } from './dto/register-professional.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import type { UserResponseDto } from './dto/user-response.dto';
import { EmailVerificationService } from './email-verification.service';
import { PasswordResetService } from './password-reset.service';
import { SessionsService } from './sessions.service';

const STRICT_LIMIT = { default: { limit: 5, ttl: 60_000 } };
const LOGIN_LIMIT = { default: { limit: 10, ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly sessions: SessionsService,
    private readonly emailVerification: EmailVerificationService,
    private readonly passwordReset: PasswordResetService,
    private readonly cookies: AuthCookiesService,
  ) {}

  @Public()
  @Throttle(STRICT_LIMIT)
  @Post('email-verification/code')
  @HttpCode(HttpStatus.ACCEPTED)
  sendEmailVerificationCode(@Body() dto: EmailDto): Promise<void> {
    return this.emailVerification.sendCode(dto.email);
  }

  @Public()
  @Throttle(LOGIN_LIMIT)
  @Post('email-verification/verify')
  @HttpCode(HttpStatus.OK)
  async verifyEmailCode(
    @Body() dto: VerifyEmailCodeDto,
  ): Promise<EmailVerificationTokenResponseDto> {
    const verificationToken = await this.emailVerification.verifyCode(
      dto.email,
      dto.code,
    );
    return { verificationToken };
  }

  @Public()
  @Throttle(STRICT_LIMIT)
  @Post('register/client')
  registerClient(@Body() dto: RegisterClientDto): Promise<UserResponseDto> {
    return this.authService.registerClient(dto);
  }

  @Public()
  @Throttle(STRICT_LIMIT)
  @Post('register/professional')
  registerProfessional(
    @Body() dto: RegisterProfessionalDto,
  ): Promise<UserResponseDto> {
    return this.authService.registerProfessional(dto);
  }

  @Public()
  @Throttle(LOGIN_LIMIT)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserResponseDto> {
    const { user, session } = await this.authService.login(dto);
    this.cookies.setSessionCookies(response, session);
    return user;
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.NO_CONTENT)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const refreshToken = this.cookies.readRefreshToken(request);

    try {
      if (!refreshToken) throw new UnauthorizedException();
      const session = await this.sessions.rotate(refreshToken);
      this.cookies.setSessionCookies(response, session);
    } catch (error) {
      // A database or network failure says nothing about the session, so the cookies survive for the next attempt.
      if (error instanceof UnauthorizedException) {
        this.cookies.clearSessionCookies(response);
      }
      throw error;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const refreshToken = this.cookies.readRefreshToken(request);
    if (refreshToken) await this.sessions.revoke(refreshToken);
    this.cookies.clearSessionCookies(response);
  }

  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser): Promise<UserResponseDto> {
    return this.authService.getCurrentUser(user.id);
  }

  @Public()
  @Throttle(STRICT_LIMIT)
  @Post('password/forgot')
  @HttpCode(HttpStatus.ACCEPTED)
  forgotPassword(@Body() dto: EmailDto): Promise<void> {
    return this.passwordReset.sendResetLink(dto.email);
  }

  @Public()
  @Throttle(STRICT_LIMIT)
  @Post('password/reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    return this.passwordReset.resetPassword(dto.token, dto.password);
  }
}

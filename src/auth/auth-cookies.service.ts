import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';

import { ACCESS_TOKEN_COOKIE } from '../common/auth/authenticated-user';
import {
  NodeEnvironment,
  type EnvironmentVariables,
} from '../config/environment';
import {
  REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE_PATH,
} from './auth.constants';
import type { IssuedSession } from './sessions.service';

@Injectable()
export class AuthCookiesService {
  private readonly baseOptions: CookieOptions;
  private readonly accessTokenMaxAgeMs: number;

  constructor(config: ConfigService<EnvironmentVariables, true>) {
    this.baseOptions = {
      httpOnly: true,
      secure:
        config.get('NODE_ENV', { infer: true }) === NodeEnvironment.Production,
      sameSite: 'lax',
    };
    this.accessTokenMaxAgeMs =
      config.get('JWT_ACCESS_TTL_MINUTES', { infer: true }) * 60 * 1000;
  }

  // Without "remember me" the refresh cookie has no expiry, so closing the browser ends the session.
  setSessionCookies(response: Response, session: IssuedSession) {
    response.cookie(ACCESS_TOKEN_COOKIE, session.accessToken, {
      ...this.baseOptions,
      path: '/',
      maxAge: this.accessTokenMaxAgeMs,
    });
    response.cookie(REFRESH_TOKEN_COOKIE, session.refreshToken, {
      ...this.baseOptions,
      path: REFRESH_TOKEN_COOKIE_PATH,
      ...(session.rememberMe && { expires: session.refreshExpiresAt }),
    });
  }

  clearSessionCookies(response: Response) {
    response.clearCookie(ACCESS_TOKEN_COOKIE, {
      ...this.baseOptions,
      path: '/',
    });
    response.clearCookie(REFRESH_TOKEN_COOKIE, {
      ...this.baseOptions,
      path: REFRESH_TOKEN_COOKIE_PATH,
    });
  }

  readRefreshToken(request: Request): string | undefined {
    return request.cookies?.[REFRESH_TOKEN_COOKIE] as string | undefined;
  }
}

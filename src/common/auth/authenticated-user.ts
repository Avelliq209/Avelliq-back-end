import type { Role } from '../../generated/prisma/enums';

export const ACCESS_TOKEN_COOKIE = 'avelliq_access';
export const ACCESS_TOKEN_AUDIENCE = 'access';

export interface AccessTokenPayload {
  sub: string;
  role: Role;
}

export interface AuthenticatedUser {
  id: string;
  role: Role;
}

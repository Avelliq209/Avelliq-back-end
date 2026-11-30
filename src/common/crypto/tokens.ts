import { createHash, randomBytes, randomInt } from 'node:crypto';

export function generateOpaqueToken(): string {
  return randomBytes(32).toString('base64url');
}

export function generateNumericCode(digits: number): string {
  return randomInt(0, 10 ** digits)
    .toString()
    .padStart(digits, '0');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

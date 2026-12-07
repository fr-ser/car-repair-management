import { timingSafeEqual } from 'crypto';
import type { Request } from 'express';

import { READ_ONLY_ROLE, TokenDto } from './auth.dto';

/** The user an API token request acts as: it has the rights of the read-only user */
export const API_TOKEN_USER: TokenDto = {
  sub: 0,
  userName: 'api-token',
  role: READ_ONLY_ROLE,
  iat: 0,
  exp: 0,
};

/** Returns the token of an `Authorization: Bearer <token>` header, if the request has one */
export function getBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  const match = header?.match(/^Bearer\s+(\S+)\s*$/i);
  return match?.[1];
}

/** True if the token matches the configured READONLY_API_TOKEN; always false if none is configured */
export function isValidApiToken(
  token: string | undefined,
  expected: string | undefined,
): boolean {
  if (!token || !expected) return false;
  return safeCompare(token, expected);
}

export function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

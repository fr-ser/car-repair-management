import { timingSafeEqual } from 'crypto';
import type { Request } from 'express';

export type Credentials = { userName: string; password: string };

/** Returns the credentials of an `Authorization: Basic <base64(user:password)>` header, if the request has one */
export function getBasicCredentials(req: Request): Credentials | undefined {
  const match = req.headers.authorization?.match(/^Basic\s+(\S+)\s*$/i);
  if (!match) return undefined;
  const decoded = Buffer.from(match[1], 'base64').toString('utf8');
  const separator = decoded.indexOf(':');
  if (separator < 0) return undefined;
  return {
    userName: decoded.slice(0, separator),
    password: decoded.slice(separator + 1),
  };
}

/** True if the credentials match the diagnostics login; always false if no diagnostics login is configured */
export function isReadOnlyUser(
  credentials: Credentials | undefined,
  readOnlyUserName: string | undefined,
  readOnlyPassword: string | undefined,
): boolean {
  if (!credentials || !readOnlyUserName || !readOnlyPassword) return false;
  // evaluate both, so the time taken does not reveal which one was wrong
  const userNameMatches = safeCompare(credentials.userName, readOnlyUserName);
  const passwordMatches = safeCompare(credentials.password, readOnlyPassword);
  return userNameMatches && passwordMatches;
}

export function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

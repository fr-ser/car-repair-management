import type { Response } from 'express';

const INVALID_CREDENTIALS_KEY = 'invalidCredentials';

/**
 * Marks a request whose username and password were checked and rejected: a failed sign-in or wrong Basic auth.
 * The request log names its user `invalid-credentials`, which fail2ban counts to block the IP address
 * (see "fail2ban" in deployment-car-repair/README.md); an expired or invalid token does not count.
 */
export function markInvalidCredentials(response: Response): void {
  response.locals[INVALID_CREDENTIALS_KEY] = true;
}

export function hasInvalidCredentials(response: Response): boolean {
  return response.locals?.[INVALID_CREDENTIALS_KEY] === true;
}

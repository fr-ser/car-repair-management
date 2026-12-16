import { IsNotEmpty, IsString } from 'class-validator';

export class LoginDto {
  @IsString()
  @IsNotEmpty()
  declare userName: string;

  @IsString()
  @IsNotEmpty()
  declare password: string;
}

// The login of the workshop (USERNAME/PASSWORD): may use the whole app except the debug endpoints
export const USER_ROLE = 'user';
// The optional login of whoever maintains the app (ADMINISTRATION_USERNAME/ADMINISTRATION_PASSWORD):
// everything the user may do, plus the debug endpoints and the debug page
export const ADMINISTRATION_ROLE = 'administration';
// The optional API login for AI assistants and other tools (READONLY_USERNAME/READONLY_PASSWORD):
// may only call endpoints that read data (GET and HEAD, plus those marked with @AllowReadOnly()), including the debug endpoints
export const READ_ONLY_ROLE = 'readonly';
export type Role =
  typeof USER_ROLE | typeof ADMINISTRATION_ROLE | typeof READ_ONLY_ROLE;

/**
 * The role of a signed token.
 * Tokens issued before the administration role existed carry 'admin' or no role; they all belong to the workshop user.
 */
export function roleOfToken(role: string | undefined): Role {
  if (role === ADMINISTRATION_ROLE || role === READ_ONLY_ROLE) return role;
  return USER_ROLE;
}

export class TokenDto {
  declare sub: number; // userId
  declare userName: string;
  // Old tokens may carry another value or none, see roleOfToken()
  declare role?: string;
  declare iat: number; // issued at
  declare exp: number; // expires at
}

/** The signed-in user that the guards put on `request.user`, with the role of the token resolved */
export type AuthenticatedUser = Omit<TokenDto, 'role'> & { role: Role };

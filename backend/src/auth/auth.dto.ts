import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsPositive,
  IsString,
  Max,
  Min,
} from 'class-validator';

import type { ClientDevice } from '@/src/common/device';

export class LoginDto {
  @IsString()
  @IsNotEmpty()
  declare userName: string;

  @IsString()
  @IsNotEmpty()
  declare password: string;
}

export class ClientDeviceDto implements ClientDevice {
  @IsInt()
  @Min(0)
  @Max(100_000)
  declare screenWidth: number;

  @IsInt()
  @Min(0)
  @Max(100_000)
  declare screenHeight: number;

  @IsInt()
  @Min(0)
  @Max(100_000)
  declare windowWidth: number;

  @IsInt()
  @Min(0)
  @Max(100_000)
  declare windowHeight: number;

  @IsNumber()
  @IsPositive()
  @Max(100)
  declare pixelRatio: number;

  @IsInt()
  @Min(0)
  @Max(1000)
  declare touchPoints: number;
}

// The login of the workshop (USERNAME/PASSWORD): may use the whole app except the debug endpoints
export const USER_ROLE = 'user';
// The optional login of whoever maintains the app (ADMINISTRATION_USERNAME/ADMINISTRATION_PASSWORD):
// everything the user may do, plus the debug endpoints and the debug page
export const ADMINISTRATION_ROLE = 'administration';
// The optional diagnostics user, for investigating problems through the API (DIAGNOSTICS_USERNAME/DIAGNOSTICS_PASSWORD):
// may only call the endpoints that name it in @Roles(), which change nothing and offer what MCP does not, e.g. the debug endpoints
export const DIAGNOSTICS_ROLE = 'diagnostics';
export const ALL_ROLES = [
  USER_ROLE,
  ADMINISTRATION_ROLE,
  DIAGNOSTICS_ROLE,
] as const;
export type Role = (typeof ALL_ROLES)[number];

export class TokenDto {
  declare sub: number; // userId
  declare userName: string;
  declare role: Role;
  declare iat: number; // issued at
  declare exp: number; // expires at
}

/** The signed-in user that the guards put on `request.user` */
export type AuthenticatedUser = TokenDto;

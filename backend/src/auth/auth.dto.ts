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
export type Role = typeof USER_ROLE | typeof ADMINISTRATION_ROLE;

/** The content of the login cookie; the role is not part of it, as the configuration decides it */
export class TokenDto {
  declare userName: string;
  /** Of the login at the time of the sign-in (see AuthService.credentialsHash) */
  declare credentialsHash: string;
  declare iat: number; // issued at
  declare exp: number; // expires at
}

/** The signed-in user that the guards put on `request.user` */
export type AuthenticatedUser = { userName: string; role: Role };

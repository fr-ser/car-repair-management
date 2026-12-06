import { IsNotEmpty, IsString } from 'class-validator';

export class LoginDto {
  @IsString()
  @IsNotEmpty()
  declare userName: string;

  @IsString()
  @IsNotEmpty()
  declare password: string;
}

export const ADMIN_ROLE = 'admin';
// May only call endpoints that read data: GET and HEAD, plus those marked with @AllowReadOnly()
export const READ_ONLY_ROLE = 'readonly';
export type Role = typeof ADMIN_ROLE | typeof READ_ONLY_ROLE;

export class TokenDto {
  declare sub: number; // userId
  declare userName: string;
  // Tokens issued before roles existed have none; they all belong to the admin
  declare role?: Role;
  declare iat: number; // issued at
  declare exp: number; // expires at
}

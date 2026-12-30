import {
  ArrayMaxSize,
  ArrayNotEmpty,
  Equals,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

import type { AuthenticatedUser } from '@/src/auth/auth.dto';

// The names are those of the OAuth specifications (RFC 6749, 7591, 7636 and 8707)

export class RegisterClientDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  declare redirect_uris: string[];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  client_name?: string;
}

export class AuthorizationRequestDto {
  @Equals('code')
  declare response_type: string;

  @IsNotEmpty()
  @IsString()
  declare client_id: string;

  @IsNotEmpty()
  @IsString()
  declare redirect_uri: string;

  @Equals('S256')
  declare code_challenge_method: string;

  // a SHA-256 hash in base64url
  @Matches(/^[\w-]{43}$/)
  declare code_challenge: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  state?: string;

  @IsOptional()
  @IsString()
  resource?: string;
}

/** The request of the assistant with the decision of the user */
export class ApproveRequestDto extends AuthorizationRequestDto {
  @IsOptional()
  @IsBoolean()
  allowWrite?: boolean;
}

export class TokenRequestDto {
  @IsIn(['authorization_code', 'refresh_token'])
  declare grant_type: 'authorization_code' | 'refresh_token';

  @IsNotEmpty()
  @IsString()
  declare client_id: string;

  @IsOptional()
  @IsString()
  resource?: string;

  @ValidateIf((dto: TokenRequestDto) => dto.grant_type !== 'refresh_token')
  @IsNotEmpty()
  @IsString()
  declare code: string;

  @ValidateIf((dto: TokenRequestDto) => dto.grant_type !== 'refresh_token')
  @IsNotEmpty()
  @IsString()
  declare redirect_uri: string;

  @ValidateIf((dto: TokenRequestDto) => dto.grant_type !== 'refresh_token')
  @IsNotEmpty()
  @IsString()
  declare code_verifier: string;

  @ValidateIf((dto: TokenRequestDto) => dto.grant_type === 'refresh_token')
  @IsNotEmpty()
  @IsString()
  declare refresh_token: string;
}

/** What the page that asks the user for consent shows */
export type AuthorizationRequestInfo = {
  /** As the assistant names itself, so it proves nothing */
  clientName: string;
  /** Where the access goes to */
  redirectHost: string;
  /** The login that the assistant would use */
  userName: string;
  /** Leads back to the assistant without access */
  cancelUrl: string;
  /** Whether this user may let the assistant change data */
  canAllowWrite: boolean;
};

/** An assistant that a user connected; the id is that of its OAuthGrant */
export type Connection = { id: string; clientName: string };

/** What a valid access token allows */
export type McpAccess = {
  user: AuthenticatedUser;
  connection: Connection;
  canWrite: boolean;
};

/** A connection as the web interface shows it */
export type ConnectionInfo = Connection & {
  /** The start of the id, which the log shows */
  shortId: string;
  userName: string;
  canWrite: boolean;
  createdAt: Date;
  lastUsedAt: Date;
};

export type TokenResponse = {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  refresh_token: string;
  scope: string;
};

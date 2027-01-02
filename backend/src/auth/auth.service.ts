import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHmac } from 'crypto';
import { CookieOptions, Response } from 'express';

import { AUTH_JWT_COOKIE_KEY, JWT_LIFETIME } from '@/src/config';

import { AuthenticatedUser, LoginDto, TokenDto } from './auth.dto';
import { PERMISSION, Permission } from './permissions';
import { safeCompare } from './safe-compare';

// sameSite 'strict' keeps other sites from sending requests with the login cookie (CSRF)
const AUTH_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
};

/** Over HTTPS the cookie is marked secure; plain HTTP (access by IP address) must keep working without it */
function cookieOptions(response: Response): CookieOptions {
  return { ...AUTH_COOKIE_OPTIONS, secure: response.req.secure };
}

export type ConfiguredUser = AuthenticatedUser & { password: string };

/** The login of the workshop (USERNAME/PASSWORD): the whole app except the debug tools */
const WORKSHOP_PERMISSIONS: readonly Permission[] = [
  PERMISSION.DATA_EDIT,
  PERMISSION.DATA_DELETE,
];
/** The optional login of whoever maintains the app (ADMINISTRATION_USERNAME/ADMINISTRATION_PASSWORD) */
const ADMINISTRATION_PERMISSIONS = Object.values(PERMISSION);

@Injectable()
export class AuthService {
  constructor(
    private jwt: JwtService,
    private config: ConfigService,
  ) {}

  /** The logins that are configured in the environment, with their permissions */
  private users(): ConfiguredUser[] {
    const users = [
      {
        userName: this.config.getOrThrow<string>('USERNAME'),
        password: this.config.getOrThrow<string>('PASSWORD'),
        permissions: WORKSHOP_PERMISSIONS,
      },
      {
        userName: this.config.get<string>('ADMINISTRATION_USERNAME'),
        password: this.config.get<string>('ADMINISTRATION_PASSWORD'),
        permissions: ADMINISTRATION_PERMISSIONS,
      },
    ];
    return users.filter((user): user is ConfiguredUser =>
      Boolean(user.userName && user.password),
    );
  }

  findUser(userName: string): ConfiguredUser | undefined {
    return this.users().find((user) => user.userName === userName);
  }

  /** The token of the user with these credentials, or undefined if they match no user */
  async signIn(dto: LoginDto): Promise<string | undefined> {
    for (const user of this.users()) {
      const userNameMatches = safeCompare(dto.userName, user.userName);
      const passwordMatches = safeCompare(dto.password, user.password);
      if (userNameMatches && passwordMatches) {
        return this.getSignedToken(user.userName);
      }
    }

    return undefined;
  }

  /**
   * Changes with the password and is undefined without such a login, so that what was allowed with a login
   * (login cookies and the connections of AI assistants) ends when it is removed or its password changes.
   * The connections store it in the database: a change of the calculation disconnects all assistants.
   */
  credentialsHash(userName: string): string | undefined {
    const user = this.findUser(userName);
    if (!user) return undefined;
    const key = createHmac(
      'sha256',
      this.config.getOrThrow<string>('JWT_SECRET'),
    )
      .update('oauth-credentials')
      .digest('hex');
    return createHmac('sha256', key)
      .update(JSON.stringify([user.userName, user.password]))
      .digest('hex');
  }

  /** The user of a login cookie, unless their login was removed or its password changed since the sign-in */
  findTokenUser(token: TokenDto): ConfiguredUser | undefined {
    const credentialsHash = this.credentialsHash(token.userName);
    // a cookie from before the hash was part of it has none
    if (!credentialsHash || credentialsHash !== token.credentialsHash) {
      return undefined;
    }
    return this.findUser(token.userName);
  }

  async getSignedToken(userName: string): Promise<string> {
    const payload = {
      userName,
      credentialsHash: this.credentialsHash(userName),
    };
    const secret: string | undefined = this.config.get('JWT_SECRET');

    return this.jwt.signAsync(payload, {
      expiresIn: JWT_LIFETIME,
      secret: secret,
    });
  }

  setAuthCookie(response: Response, token: string) {
    response.cookie(AUTH_JWT_COOKIE_KEY, token, cookieOptions(response));
  }

  clearAuthCookie(response: Response) {
    response.clearCookie(AUTH_JWT_COOKIE_KEY, cookieOptions(response));
  }
}

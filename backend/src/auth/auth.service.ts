import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { CookieOptions, Response } from 'express';

import { AUTH_JWT_COOKIE_KEY, JWT_LIFETIME } from '@/src/config';

import {
  ADMINISTRATION_ROLE,
  DIAGNOSTICS_ROLE,
  LoginDto,
  Role,
  USER_ROLE,
} from './auth.dto';
import { safeCompare } from './basic-auth';

// sameSite 'strict' keeps other sites from sending requests with the login cookie (CSRF)
const AUTH_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
};

/** Over HTTPS the cookie is marked secure; plain HTTP (access by IP address) must keep working without it */
function cookieOptions(response: Response): CookieOptions {
  return { ...AUTH_COOKIE_OPTIONS, secure: response.req.secure };
}

export type ConfiguredUser = { userName: string; password: string; role: Role };

@Injectable()
export class AuthService {
  constructor(
    private jwt: JwtService,
    private config: ConfigService,
  ) {}

  /** The logins that are configured in the environment */
  private users(): ConfiguredUser[] {
    const users = [
      {
        userName: this.config.getOrThrow<string>('USERNAME'),
        password: this.config.getOrThrow<string>('PASSWORD'),
        role: USER_ROLE,
      },
      {
        userName: this.config.get<string>('ADMINISTRATION_USERNAME'),
        password: this.config.get<string>('ADMINISTRATION_PASSWORD'),
        role: ADMINISTRATION_ROLE,
      },
      {
        userName: this.config.get<string>('DIAGNOSTICS_USERNAME'),
        password: this.config.get<string>('DIAGNOSTICS_PASSWORD'),
        role: DIAGNOSTICS_ROLE,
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
        return this.getSignedToken(user.userName, user.role);
      }
    }

    return undefined;
  }

  async getSignedToken(
    userName: string,
    role: Role = USER_ROLE,
  ): Promise<string> {
    const payload = {
      sub: 0,
      userName,
      role,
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

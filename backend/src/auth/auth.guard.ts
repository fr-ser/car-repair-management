import {
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import type { Request, Response } from 'express';

import { GLOBAL_API_PREFIX } from '@/src/config';

import { ALLOW_BASIC_AUTH_KEY, IS_PUBLIC_KEY } from './auth.decorator';
import { AuthenticatedUser, DIAGNOSTICS_ROLE } from './auth.dto';
import { getBasicCredentials, isDiagnosticsUser } from './basic-auth';
import { markInvalidCredentials } from './invalid-credentials';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(
    private reflector: Reflector,
    private config: ConfigService,
  ) {
    super();
  }

  canActivate(context: ExecutionContext) {
    // check if the route is public
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    // Check if it's a static file request
    // Assuming static files don't start with /api
    const request = context.switchToHttp().getRequest<Request>();
    if (!request.path.startsWith(`/${GLOBAL_API_PREFIX}`)) return true;

    // Basic auth replaces the cookie: it must be the diagnostics user, and the route must allow it
    const credentials = getBasicCredentials(request);
    if (credentials !== undefined) {
      const allowBasicAuth = this.reflector.getAllAndOverride<boolean>(
        ALLOW_BASIC_AUTH_KEY,
        [context.getHandler(), context.getClass()],
      );
      const userName = this.config.get<string>('DIAGNOSTICS_USERNAME');
      const password = this.config.get<string>('DIAGNOSTICS_PASSWORD');
      if (!isDiagnosticsUser(credentials, userName, password)) {
        // a wrong password counts for fail2ban, a right one on a route without Basic auth does not
        markInvalidCredentials(context.switchToHttp().getResponse<Response>());
        throw new UnauthorizedException();
      }
      if (!allowBasicAuth) throw new UnauthorizedException();
      const user: AuthenticatedUser = {
        sub: 0,
        userName: credentials.userName,
        role: DIAGNOSTICS_ROLE,
        iat: 0,
        exp: 0,
      };
      request.user = user;
      return true;
    }

    // For all other routes, apply JWT authentication
    return super.canActivate(context);
  }
}

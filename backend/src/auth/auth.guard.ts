import {
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { Request } from 'express';

import { GLOBAL_API_PREFIX } from '@/src/config';

import { API_TOKEN_USER, getBearerToken, isValidApiToken } from './api-token';
import { ALLOW_API_TOKEN_KEY, IS_PUBLIC_KEY } from './auth.decorator';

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

    // A bearer token replaces the cookie: it must be the API token, and the route must allow it
    const bearerToken = getBearerToken(request);
    if (bearerToken !== undefined) {
      const allowApiToken = this.reflector.getAllAndOverride<boolean>(
        ALLOW_API_TOKEN_KEY,
        [context.getHandler(), context.getClass()],
      );
      const expected = this.config.get<string>('READONLY_API_TOKEN');
      if (!allowApiToken || !isValidApiToken(bearerToken, expected)) {
        throw new UnauthorizedException();
      }
      request.user = API_TOKEN_USER;
      return true;
    }

    // For all other routes, apply JWT authentication
    return super.canActivate(context);
  }
}

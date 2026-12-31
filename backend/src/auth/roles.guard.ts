import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';

import { ROLES_KEY } from './auth.decorator';
import { AuthenticatedUser, DIAGNOSTICS_ROLE, Role } from './auth.dto';

/**
 * Runs after JwtAuthGuard and keeps all other roles away from endpoints marked with @Roles(),
 * and the diagnostics user away from all endpoints that do not name it there
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    const request = context.switchToHttp().getRequest<Request>();
    const user = request.user as AuthenticatedUser | undefined;
    if (!roles && user?.role !== DIAGNOSTICS_ROLE) return true;
    if (user && roles?.includes(user.role)) return true;

    throw new ForbiddenException('Role may not use this endpoint');
  }
}

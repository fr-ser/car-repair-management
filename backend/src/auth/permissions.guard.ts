import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';

import { IS_PUBLIC_KEY, PERMISSION_KEY } from './auth.decorator';
import { AuthenticatedUser } from './auth.dto';
import { PERMISSION, Permission } from './permissions';

/** What an endpoint without a decorator needs, so that a new one that changes data is never open by mistake */
function defaultPermission(method: string): Permission | null {
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return null;
  return method === 'DELETE' ? PERMISSION.DATA_DELETE : PERMISSION.DATA_EDIT;
}

/** Runs after JwtAuthGuard and refuses users without the permission that the endpoint needs */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const decorated = this.reflector.getAllAndOverride<
      Permission | null | undefined
    >(PERMISSION_KEY, targets);
    const required =
      decorated === undefined ? defaultPermission(request.method) : decorated;
    if (required === null) return true;

    const user = request.user as AuthenticatedUser | undefined;
    if (user?.permissions.includes(required)) return true;
    throw new ForbiddenException(`This needs the permission "${required}"`);
  }
}

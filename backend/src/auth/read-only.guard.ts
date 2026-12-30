import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';

import { ALLOW_READ_ONLY_KEY } from './auth.decorator';
import { AuthenticatedUser, READ_ONLY_ROLE } from './auth.dto';

const READ_METHODS = ['GET', 'HEAD'];

/** Runs after JwtAuthGuard and keeps the diagnostics login away from endpoints that change data */
@Injectable()
export class ReadOnlyGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const user = request.user as AuthenticatedUser | undefined;

    if (user?.role !== READ_ONLY_ROLE) return true;
    if (READ_METHODS.includes(request.method)) return true;

    const allowReadOnly = this.reflector.getAllAndOverride<boolean>(
      ALLOW_READ_ONLY_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (allowReadOnly) return true;

    throw new ForbiddenException('Read-only user may not change data');
  }
}

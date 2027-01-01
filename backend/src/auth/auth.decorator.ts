import { SetMetadata } from '@nestjs/common';

import type { Role } from './auth.dto';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ROLES_KEY = 'roles';
/** Limits an endpoint to the given roles; endpoints without it are open to every role (see RolesGuard) */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

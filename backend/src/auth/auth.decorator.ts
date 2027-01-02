import { SetMetadata } from '@nestjs/common';

import type { Permission } from './permissions';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const PERMISSION_KEY = 'permission';
/**
 * Limits an endpoint to users with the permission.
 * Without it, reading is open to every user, DELETE needs `data:delete` and everything else `data:edit`.
 */
export const RequirePermission = (permission: Permission) =>
  SetMetadata(PERMISSION_KEY, permission);
/** Opens an endpoint to every signed-in user, for requests that are no GET but do not change the data of the shop */
export const AnyUser = () => SetMetadata(PERMISSION_KEY, null);

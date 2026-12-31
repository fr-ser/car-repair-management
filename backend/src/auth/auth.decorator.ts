import { SetMetadata } from '@nestjs/common';

import type { Role } from './auth.dto';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ALLOW_BASIC_AUTH_KEY = 'allowBasicAuth';
/**
 * Lets the diagnostics user authenticate with HTTP Basic auth (`Authorization: Basic ...`) instead of the login cookie.
 * Meant for the debug endpoints, so tools without a browser can read them.
 */
export const AllowBasicAuth = () => SetMetadata(ALLOW_BASIC_AUTH_KEY, true);

export const ROLES_KEY = 'roles';
/**
 * Limits an endpoint to the given roles; endpoints without it are open to every role except the diagnostics user (see RolesGuard).
 * Add DIAGNOSTICS_ROLE only to an endpoint that changes nothing and offers what AI assistants do not get over MCP (ADR-012).
 */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ALLOW_READ_ONLY_KEY = 'allowReadOnly';
/** Lets the read-only user call an endpoint that only reads data despite not being GET (e.g. a POST with a body) */
export const AllowReadOnly = () => SetMetadata(ALLOW_READ_ONLY_KEY, true);

export const ALLOW_BASIC_AUTH_KEY = 'allowBasicAuth';
/**
 * Lets the read-only user authenticate with HTTP Basic auth (`Authorization: Basic ...`) instead of the login cookie.
 * Meant for the debug endpoints, so tools without a browser can read them.
 */
export const AllowBasicAuth = () => SetMetadata(ALLOW_BASIC_AUTH_KEY, true);

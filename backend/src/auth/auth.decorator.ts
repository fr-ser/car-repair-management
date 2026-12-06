import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ALLOW_READ_ONLY_KEY = 'allowReadOnly';
/** Lets the read-only user call an endpoint that only reads data despite not being GET (e.g. a POST with a body) */
export const AllowReadOnly = () => SetMetadata(ALLOW_READ_ONLY_KEY, true);

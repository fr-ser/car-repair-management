import { ExecutionContext, Type, createParamDecorator } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { Request } from 'express';

import { OAuthError } from './oauth-error';

/**
 * The validated parameters of an OAuth request, from the query of a GET request, else from the body.
 * Unlike the global validation pipe, it ignores unknown parameters, as OAuth requires.
 */
export const OAuthParams = createParamDecorator(
  (dto: Type<object>, context: ExecutionContext) => {
    const request = context.switchToHttp().getRequest<Request>();
    const values: unknown =
      request.method === 'GET' ? request.query : request.body;
    const isObject =
      typeof values === 'object' && values !== null && !Array.isArray(values);

    const params = plainToInstance(dto, isObject ? values : {});
    const errors = validateSync(params, { whitelist: true });
    if (errors.length > 0) {
      const messages = errors.flatMap((error) =>
        Object.values(error.constraints ?? {}),
      );
      throw new OAuthError('invalid_request', messages.join(', '));
    }
    return params;
  },
);

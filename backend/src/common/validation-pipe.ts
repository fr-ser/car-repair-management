import { ValidationPipe } from '@nestjs/common';

/** Checks data from outside against its DTO: for all requests, and for the MCP tools, which Nest does not check */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true, // strips properties not in DTO
    forbidNonWhitelisted: true, // throws error for unknown props
    transform: true, // auto-transforms payloads to DTO class
    transformOptions: {
      enableImplicitConversion: true, // allows type coercion
    },
  });
}

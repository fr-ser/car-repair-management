import {
  ArgumentsHost,
  Catch,
  ConflictException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Request } from 'express';

import { Prisma } from '@/src/generated/prisma/client';

/**
 * Answers database errors that the request caused with 404 or 409 instead of 500,
 * so services do not have to check for unknown ids, duplicates and references themselves.
 * All other database errors stay a logged 500.
 */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter extends BaseExceptionFilter {
  catch(error: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const { method } = host.switchToHttp().getRequest<Request>();
    super.catch(toHttpException(error, method) ?? error, host);
  }
}

/** The HTTP error for a database error that the request caused, or undefined for all others */
export function toHttpException(
  error: Prisma.PrismaClientKnownRequestError,
  method?: string,
): HttpException | undefined {
  // https://www.prisma.io/docs/orm/reference/error-reference#error-codes
  switch (error.code) {
    case 'P2025':
      return new NotFoundException('Record not found');
    case 'P2002':
      return new ConflictException('A record with this value already exists');
    case 'P2003':
      return new ConflictException(
        method === 'DELETE'
          ? 'The record is still used by other records'
          : 'The request refers to a record that does not exist',
      );
  }
}

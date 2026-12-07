import { Body, Controller, HttpCode, Post } from '@nestjs/common';

import { AllowBasicAuth, AllowReadOnly } from '@/src/auth/auth.decorator';

import { SqlQueryDto } from './sql-query.dto';
import type { SqlQueryResult } from './sql-query.dto';
import { SqlQueryService } from './sql-query.service';

/**
 * Developer-facing, read-only SQL access to the database, used by the debug page.
 * It is POST only to send the SQL in the body, and the connection cannot change the database.
 */
@Controller('sql')
@AllowBasicAuth()
export class SqlQueryController {
  constructor(private sqlQueryService: SqlQueryService) {}

  @Post()
  @AllowReadOnly() // POST only to send the SQL; the connection is read-only
  @HttpCode(200)
  query(@Body() body: SqlQueryDto): SqlQueryResult {
    return this.sqlQueryService.query(body.sql);
  }
}

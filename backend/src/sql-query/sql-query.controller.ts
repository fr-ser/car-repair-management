import { Body, Controller, HttpCode, Post } from '@nestjs/common';

import { SqlQueryDto } from './sql-query.dto';
import type { SqlQueryResult } from './sql-query.dto';
import { SqlQueryService } from './sql-query.service';

/**
 * Developer-facing, read-only SQL access to the database, used by the debug page.
 * It is POST only to send the SQL in the body.
 * The read-only user may not call it, because it also reads tables the API never exposes (e.g. password hashes).
 */
@Controller('sql')
export class SqlQueryController {
  constructor(private sqlQueryService: SqlQueryService) {}

  @Post()
  @HttpCode(200)
  query(@Body() body: SqlQueryDto): SqlQueryResult {
    return this.sqlQueryService.query(body.sql);
  }
}

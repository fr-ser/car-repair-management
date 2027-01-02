import { Body, Controller, HttpCode, Post } from '@nestjs/common';

import { RequirePermission } from '@/src/auth/auth.decorator';
import { PERMISSION } from '@/src/auth/permissions';

import { SqlQueryDto } from './sql-query.dto';
import type { SqlQueryResult } from './sql-query.dto';
import { SqlQueryService } from './sql-query.service';

/**
 * Read-only SQL access to the database for the debug page; AI assistants use the MCP tool `query_database`.
 * It is POST only to send the SQL in the body, and the connection cannot change the database.
 */
@Controller('sql')
@RequirePermission(PERMISSION.DEBUG)
export class SqlQueryController {
  constructor(private sqlQueryService: SqlQueryService) {}

  @Post()
  @HttpCode(200)
  query(@Body() body: SqlQueryDto): SqlQueryResult {
    return this.sqlQueryService.query(body.sql);
  }
}

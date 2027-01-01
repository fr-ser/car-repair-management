import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import {
  MAX_SQL_ROWS,
  SqlQueryService,
} from '@/src/sql-query/sql-query.service';

import { AddTool } from './mcp-tools';

/**
 * The tools for investigating problems of the app, only for assistants that the administration connected.
 * Like the reading tools they must not change anything.
 */
@Injectable()
export class McpAdministrationTools {
  constructor(private sqlQuery: SqlQueryService) {}

  addTo(addTool: AddTool) {
    addTool(
      'query_database',
      {
        title: 'Datenbank abfragen (SQL)',
        description: `Runs one read-only SQL statement on the SQLite database of the app, to investigate problems of the app or its data. For questions about the shop use the other tools, which know its rules. Only a statement that returns rows is allowed, and only one in each call. Find the tables and their columns with "SELECT name, sql FROM sqlite_master" first; "Order" has to be quoted. The result has the names of the "columns" and the "rows" with their values in the same order, at most ${MAX_SQL_ROWS}: "truncated" is true if there were more. Select only the columns and rows you need, as they can be personal data and the size of an answer is limited. There is no timeout and a slow query blocks the app for all users, so avoid joins without a condition. Dates are texts like "2026-12-31", and points in time such as createdAt are texts in UTC.`,
        inputSchema: z.strictObject({
          sql: z
            .string()
            .trim()
            .min(1)
            .describe('One SQL statement, e.g. a SELECT'),
        }),
      },
      ({ sql }) => Promise.resolve(this.sqlQuery.query(sql)),
    );
  }
}

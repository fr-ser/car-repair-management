import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import {
  MAX_SQL_ROWS,
  SqlQueryService,
} from '@/src/sql-query/sql-query.service';

import { AddTool } from './mcp-tools';

/**
 * The tools for ad hoc questions and problems of the app, not for the daily work, only for assistants that the administration connected.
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
        description: `Runs one read-only SQL statement on the SQLite database of the app. Only for ad hoc questions that no other tool can answer, such as a one-off report or the cause of a problem in the data. Never use it for the daily work, such as finding a client, car, order, document or price: use the other tools whenever possible, as they know the rules of the shop, which the tables do not show. If an answer comes from this tool, say so, as it can differ from what the app shows. Only a statement that returns rows is allowed, and only one in each call. Find the tables and their columns with "SELECT name, sql FROM sqlite_master" first; "Order" has to be quoted. The result has the names of the "columns" and the "rows" with their values in the same order, at most ${MAX_SQL_ROWS}: "truncated" is true if there were more. Select only the columns and rows you need, as they can be personal data and the size of an answer is limited. There is no timeout and a slow query blocks the app for all users, so avoid joins without a condition. Dates are texts like "2026-12-31", and points in time such as createdAt are texts in UTC.`,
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

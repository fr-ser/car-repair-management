import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Database from 'better-sqlite3';
import path from 'path';

import { SqlQueryResult } from './sql-query.dto';

export const MAX_SQL_ROWS = 1000;

// JSON cannot carry binary data, so a blob is shown by its size only
function toJsonValue(value: unknown): unknown {
  if (Buffer.isBuffer(value)) return `<blob: ${value.length} bytes>`;
  return value;
}

@Injectable()
export class SqlQueryService {
  constructor(private configService: ConfigService) {}

  private databasePath() {
    const url = this.configService.getOrThrow<string>('DATABASE_URL');
    return path.resolve(process.cwd(), url.replace(/^file:/, ''));
  }

  /**
   * Runs one SQL statement on a separate read-only connection,
   * so SQLite itself rejects anything that would change the database.
   */
  query(sql: string): SqlQueryResult {
    const db = new Database(this.databasePath(), {
      readonly: true,
      fileMustExist: true,
    });
    try {
      const statement = db.prepare(sql);
      if (!statement.reader) {
        throw new BadRequestException(
          'Only statements that return rows are allowed (e.g. SELECT)',
        );
      }
      statement.raw(true);

      const columns = statement.columns().map((column) => column.name);
      const rows: unknown[][] = [];
      let truncated = false;
      for (const row of statement.iterate() as IterableIterator<unknown[]>) {
        if (rows.length === MAX_SQL_ROWS) {
          truncated = true;
          break;
        }
        rows.push(row.map(toJsonValue));
      }
      return { columns, rows, truncated };
    } catch (error) {
      if (
        error instanceof Database.SqliteError ||
        error instanceof RangeError
      ) {
        throw new BadRequestException(error.message);
      }
      throw error;
    } finally {
      db.close();
    }
  }
}

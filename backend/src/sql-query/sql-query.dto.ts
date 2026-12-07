import { IsNotEmpty, IsString } from 'class-validator';

export class SqlQueryDto {
  /** A single SQL statement that returns rows, e.g. a SELECT */
  @IsString()
  @IsNotEmpty()
  declare sql: string;
}

export type SqlQueryResult = {
  columns: string[];
  rows: unknown[][];
  /** True if the statement returned more than MAX_SQL_ROWS rows and the rest was dropped */
  truncated: boolean;
};

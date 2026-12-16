import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

import { LOG_LEVELS, type LogLevelFilter } from './logs.service';

// Query params arrive as strings, so 'false' would otherwise become true with implicit conversion
const toBoolean = ({
  obj,
  key,
}: {
  obj: Record<string, unknown>;
  key: string;
}) => obj[key] === true || obj[key] === 'true' || obj[key] === '1';

export class LogsQueryDto {
  /** Only keep lines matching this regular expression (like `grep -E`) */
  @IsOptional()
  @IsString()
  grep: string | undefined;

  /** Only keep lines of this level or a more severe one (e.g. `warn` keeps WARN, ERROR and FATAL) */
  @IsOptional()
  @IsIn(LOG_LEVELS)
  level: LogLevelFilter | undefined;

  /** Drop lines matching this regular expression (like `grep -v -E`) */
  @IsOptional()
  @IsString()
  exclude: string | undefined;

  /** Match `grep` and `exclude` case-insensitively (like `grep -i`) */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  ignoreCase: boolean = false;

  /** Also keep this many lines before and after every match (like `grep -C`) */
  @IsOptional()
  @IsInt()
  @Min(0)
  context: number = 0;

  /** Only return the last N lines after filtering (like `tail -n`) */
  @IsOptional()
  @Type(() => Number) // the optional union type hides `number` from implicit conversion
  @IsInt()
  @Min(1)
  tail: number | undefined;

  /** Send the logs as a file download instead of showing them in the browser */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  download: boolean = false;
}

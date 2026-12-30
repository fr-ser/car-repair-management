import { Transform } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** Far longer than any name or title; SQLite fails with an error for very long patterns */
export const MAX_SEARCH_LENGTH = 200;

export class SearchPaginationQueryDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 10;

  get skip(): number {
    return (this.page - 1) * this.limit;
  }

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(MAX_SEARCH_LENGTH)
  search: string | undefined;
}

export class PaginationMeta {
  declare totalItems: number;
  declare page: number;
  declare limit: number;
  declare totalPages: number;
  declare hasNextPage: boolean;
}

export class PaginatedResponseDto<T> {
  data: T[];
  meta: PaginationMeta;

  constructor(
    data: T[],
    totalItems: number,
    query: { page: number; limit: number },
  ) {
    this.data = data;
    this.meta = {
      totalItems,
      page: query.page,
      limit: query.limit,
      totalPages: Math.ceil(totalItems / query.limit),
      hasNextPage: query.page < Math.ceil(totalItems / query.limit),
    };
  }
}

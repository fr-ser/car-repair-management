import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
} from 'class-validator';

import { IsIsoDate } from '@/src/common/class-validators';
import { SearchPaginationQueryDto } from '@/src/common/dto/pagination.dto';

export const DOCUMENT_TYPE = {
  INVOICE: 'invoice',
  OFFER: 'offer',
} as const;

export type DocumentType = (typeof DOCUMENT_TYPE)[keyof typeof DOCUMENT_TYPE];

export class DocumentsQueryDto extends SearchPaginationQueryDto {
  @IsOptional()
  @IsIn([...Object.values(DOCUMENT_TYPE)])
  type?: DocumentType;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  orderId?: number;
}

// One table page at most: rendering is slow on the production machine
export const BULK_PDF_MAX_DOCUMENTS = 100;

export class BulkPdfDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(BULK_PDF_MAX_DOCUMENTS)
  @IsInt({ each: true })
  declare ids: number[];
}

export class CreateDocumentDto {
  @IsInt()
  declare orderId: number;

  @IsIn([...Object.values(DOCUMENT_TYPE)])
  declare type: DocumentType;

  @IsOptional()
  @IsIsoDate()
  documentDate?: string;
}

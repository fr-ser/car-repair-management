import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
} from 'class-validator';

import { IsIsoDate } from '@/src/common/class-validators';

export const DOCUMENT_TYPE = {
  INVOICE: 'invoice',
  OFFER: 'offer',
} as const;

export type DocumentType = (typeof DOCUMENT_TYPE)[keyof typeof DOCUMENT_TYPE];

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

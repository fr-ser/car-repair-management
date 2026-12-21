import type { TFunction } from 'i18next';

import { DOCUMENT_TYPE, DocumentType } from '@/src/types/documents';

function isDocumentType(type: string): type is DocumentType {
  return Object.values(DOCUMENT_TYPE).some((value) => value === type);
}

/** The label of a document type in the web interface (not in the document itself, which stays German) */
export function documentTypeLabel(type: string, t: TFunction): string {
  return isDocumentType(type) ? t(`documents.type.${type}`) : type;
}

import type { TFunction } from 'i18next';

import { DOCUMENT_TYPE, DocumentType } from '@/src/types/documents';
import { ORDER_STATUS, OrderStatus } from '@/src/types/orders';

function isOrderStatus(status: string): status is OrderStatus {
  return Object.values(ORDER_STATUS).some((value) => value === status);
}

/** The label of an order status in the web interface; an unknown status is shown as it is */
export function orderStatusLabel(status: string, t: TFunction): string {
  return isOrderStatus(status) ? t(`orders.status.${status}`) : status;
}

function isDocumentType(type: string): type is DocumentType {
  return Object.values(DOCUMENT_TYPE).some((value) => value === type);
}

/** The label of a document type in the web interface (not in the document itself, which stays German) */
export function documentTypeLabel(type: string, t: TFunction): string {
  return isDocumentType(type) ? t(`documents.type.${type}`) : type;
}

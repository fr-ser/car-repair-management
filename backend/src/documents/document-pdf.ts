import type { Response } from 'express';

import { DOCUMENT_TYPE } from './document.dto';
import { DocumentForRender, renderPDF } from './renderPDF';
import { embedZugferd } from './zugferd';

/** The PDF of a single document as the client gets it: an invoice contains its e-invoice. */
export async function createDocumentPdf(
  document: DocumentForRender,
): Promise<Buffer> {
  const pdf = await renderPDF(document);
  return document.type === DOCUMENT_TYPE.INVOICE
    ? embedZugferd(pdf, document)
    : pdf;
}

export type PdfFile = { filename: string; content: Buffer };

/** Offers can lack a document number; invoice generation requires one. */
export function documentPdfFilename({
  id,
  type,
  documentNumber,
}: {
  id: number;
  type: string;
  documentNumber: string | null;
}): string {
  const suffix = type === DOCUMENT_TYPE.INVOICE ? '_ZUGFeRD' : '';
  return `${documentNumber ?? id}${suffix}.pdf`;
}

/** Answers a request with a file to download */
export function sendPdf(res: Response, { filename, content }: PdfFile) {
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Content-Length': String(content.length),
  });
  res.end(content);
}

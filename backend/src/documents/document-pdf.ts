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

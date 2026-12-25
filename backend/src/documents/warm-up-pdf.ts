import { Logger } from '@nestjs/common';

import { DOCUMENT_TYPE } from './document.dto';
import { DocumentForRender, renderPDF } from './renderPDF';
import { embedZugferd } from './zugferd';

const logger = new Logger('WarmUpPdf');

const SAMPLE_INVOICE: DocumentForRender = {
  documentNumber: 'warm-up',
  type: DOCUMENT_TYPE.INVOICE,
  documentDate: '2026-01-01',
  paymentMethod: null,
  paymentDueDate: null,
  clientCompany: null,
  clientFirstName: 'Sample',
  clientLastName: 'Client',
  clientStreet: 'Street 1',
  clientPostalCode: '12345',
  clientCity: 'City',
  clientNumber: 'K0',
  carLicensePlate: 'B-AB 123',
  carManufacturer: 'Manufacturer',
  carModel: 'Model',
  carVin: null,
  carMileage: null,
  positions: [
    {
      type: 'item',
      text: null,
      articleId: '1',
      description: 'Sample item',
      pricePerUnit: 1,
      amount: 1,
      discount: 0,
    },
  ],
};

/**
 * Creates and drops a sample invoice.
 * The first invoice after a start is much slower than the others (7 instead of 2 seconds on the production machine),
 * because the e-invoice library then compiles its validation schema, which it keeps until the app stops.
 * Doing that at the start keeps the user who downloads the first invoice from waiting for it.
 */
export async function warmUpPdf(): Promise<void> {
  const start = performance.now();
  try {
    await embedZugferd(await renderPDF(SAMPLE_INVOICE), SAMPLE_INVOICE);
  } catch (error) {
    // the app works without it, only the first invoice is slower
    logger.warn(`PDF warm-up failed: ${String(error)}`);
    return;
  }
  logger.log(`PDF warm-up took ${Math.round(performance.now() - start)}ms`);
}

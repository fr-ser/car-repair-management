import { describe, expect, it } from 'vitest';

import { documentPdfFilename } from './document-pdf';

describe('documentPdfFilename', () => {
  it.each([
    ['invoice', '26-01-001', '26-01-001_ZUGFeRD.pdf'],
    ['offer', '26-01-002-K', '26-01-002-K.pdf'],
    ['invoice', null, '42_ZUGFeRD.pdf'],
  ])(
    'uses the document number for the PDF of an %s',
    (type, documentNumber, filename) => {
      expect(documentPdfFilename({ id: 42, type, documentNumber })).toBe(
        filename,
      );
    },
  );
});

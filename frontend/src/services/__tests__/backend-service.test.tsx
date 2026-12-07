import { afterEach, describe, expect, it, vi } from 'vitest';

import { RequestError } from '@/src/types/errors';

import {
  deleteArticle,
  downloadDocumentPdf,
  downloadDocumentsPdf,
  fetchClients,
  logsUrl,
} from '../backend-service';

describe('PDF downloads', () => {
  const invoice = { id: 1, type: 'invoice', documentNumber: 'invoice' };

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('surfaces the invoice validation error returned by the backend', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        headers: new Headers({ 'Content-Type': 'application/json' }),
        json: async () => ({ message: 'Position 1 is incomplete' }),
      }),
    );

    await expect(downloadDocumentPdf(invoice)).rejects.toThrowError(
      new RequestError('Error! Position 1 is incomplete'),
    );
  });

  it('uses the same error handling for bulk downloads', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        headers: new Headers({ 'Content-Type': 'application/json' }),
        json: async () => ({ message: ['Invalid document ID'] }),
      }),
    );

    await expect(downloadDocumentsPdf([1])).rejects.toThrowError(
      new RequestError('Error! Invalid document ID'),
    );
  });

  it('redirects unauthorized downloads to login without consuming the PDF', async () => {
    const location = { href: '' };
    const blob = vi.fn();
    vi.stubGlobal('window', { location });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        headers: new Headers(),
        blob,
      }),
    );

    await downloadDocumentPdf(invoice);

    expect(location.href).toBe('/login');
    expect(blob).not.toHaveBeenCalled();
  });

  it('uses the standard error for a non-JSON failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 502,
        headers: new Headers({ 'Content-Type': 'text/html' }),
      }),
    );

    await expect(downloadDocumentPdf(invoice)).rejects.toThrowError(
      new RequestError('Error! Unknown error'),
    );
  });

  it('downloads the PDF using the supplied filename', async () => {
    const blob = new Blob(['PDF'], { type: 'application/pdf' });
    const createObjectURL = vi.fn().mockReturnValue('blob:invoice');
    const revokeObjectURL = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.download).toBe('invoice_ZUGFeRD.pdf');
      });
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, blob: async () => blob }),
    );

    vi.useFakeTimers();
    await downloadDocumentPdf(invoice);

    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(click).toHaveBeenCalledOnce();
    // revoked later, as revoking right away can cancel the download in some browsers
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:invoice');
    vi.useRealTimers();
  });
});

describe('logsUrl', () => {
  const empty = {
    grep: '',
    exclude: '',
    ignoreCase: false,
    context: '',
    tail: '',
    download: false,
  };

  it('omits empty filters', () => {
    expect(logsUrl(empty)).toBe('/api/logs');
  });

  it('encodes every filter as a query param', () => {
    const url = new URL(
      logsUrl({
        grep: 'error|warn',
        exclude: 'scanner',
        ignoreCase: true,
        context: '5',
        tail: '100',
        download: true,
      }),
      'http://localhost',
    );
    expect(url.pathname).toBe('/api/logs');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      grep: 'error|warn',
      exclude: 'scanner',
      ignoreCase: 'true',
      context: '5',
      tail: '100',
      download: 'true',
    });
  });
});

describe('apiFetch', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('reports an error response without a JSON body as an error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 502,
        json: async () => {
          throw new SyntaxError('Unexpected token <');
        },
      }),
    );

    await expect(fetchClients()).rejects.toThrowError(
      new RequestError('Error! Unknown error'),
    );
  });

  it('redirects to login on a 401 without a body', async () => {
    const location = { href: '' };
    vi.stubGlobal('window', { location });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => {
          throw new SyntaxError('Unexpected end of JSON input');
        },
      }),
    );

    await fetchClients();

    expect(location.href).toBe('/login');
  });

  it('encodes article ids in the URL', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({}),
    });
    vi.stubGlobal('fetch', fetchMock);

    await deleteArticle('A/12?#%');

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/articles/A%2F12%3F%23%25',
      expect.anything(),
    );
  });
});

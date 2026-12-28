import { describe, expect, it, vi } from 'vitest';

import { RequestError, SignedOutError } from '@/src/types/errors';

import {
  deleteArticle,
  downloadDocumentPdf,
  downloadDocumentsPdf,
  fetchClients,
  logsUrl,
} from '../backend-service';

function stubFetch(response: object) {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('PDF downloads', () => {
  const invoice = { id: 1, type: 'invoice', documentNumber: 'invoice' };

  it('surfaces the invoice validation error returned by the backend', async () => {
    stubFetch({
      ok: false,
      status: 400,
      headers: new Headers({ 'Content-Type': 'application/json' }),
      json: async () => ({ message: 'Position 1 is incomplete' }),
    });

    await expect(downloadDocumentPdf(invoice)).rejects.toThrowError(
      new RequestError('Error! Position 1 is incomplete', 400),
    );
  });

  it('uses the same error handling for bulk downloads', async () => {
    stubFetch({
      ok: false,
      status: 400,
      headers: new Headers({ 'Content-Type': 'application/json' }),
      json: async () => ({ message: ['Invalid document ID'] }),
    });

    await expect(downloadDocumentsPdf([1])).rejects.toThrowError(
      new RequestError('Error! Invalid document ID', 400),
    );
  });

  it('redirects unauthorized downloads to login without consuming the PDF', async () => {
    const location = { href: '', pathname: '/cars', search: '', hash: '' };
    const blob = vi.fn();
    vi.stubGlobal('window', { location });
    stubFetch({
      ok: false,
      status: 401,
      headers: new Headers(),
      blob,
    });

    await downloadDocumentPdf(invoice);

    expect(location.href).toBe('/login?from=%2Fcars');
    expect(blob).not.toHaveBeenCalled();
  });

  it('uses the standard error for a non-JSON failure', async () => {
    stubFetch({
      ok: false,
      status: 502,
      headers: new Headers({ 'Content-Type': 'text/html' }),
    });

    await expect(downloadDocumentPdf(invoice)).rejects.toThrowError(
      new RequestError('Error! Unknown error', 502),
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
    stubFetch({ ok: true, blob: async () => blob });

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
    level: '' as const,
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
        level: 'warn',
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
      level: 'warn',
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
  it('reports an error response without a JSON body as an error', async () => {
    stubFetch({
      ok: false,
      status: 502,
      json: async () => {
        throw new SyntaxError('Unexpected token <');
      },
    });

    await expect(fetchClients()).rejects.toThrowError(
      new RequestError('Error! Unknown error', 502),
    );
  });

  it('redirects to login on a 401 without a body', async () => {
    const location = { href: '', pathname: '/cars', search: '', hash: '' };
    vi.stubGlobal('window', { location });
    stubFetch({
      ok: false,
      status: 401,
      json: async () => {
        throw new SyntaxError('Unexpected end of JSON input');
      },
    });

    // an error, so that the caller does not take it for a success
    await expect(fetchClients()).rejects.toThrowError(SignedOutError);

    expect(location.href).toBe('/login?from=%2Fcars');
  });

  it('encodes article ids in the URL', async () => {
    const fetchMock = stubFetch({
      ok: true,
      status: 200,
      json: async () => ({}),
    });

    await deleteArticle('A/12?#%');

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/articles/A%2F12%3F%23%25',
      expect.anything(),
    );
  });
});

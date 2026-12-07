import { DropboxResponseError } from 'dropbox';
import { describe, expect, it, vi } from 'vitest';

import { DropboxService } from './dropbox.service';

function makeService(client: Record<string, unknown>) {
  const service = new DropboxService({} as never);
  (service as unknown as { client: unknown }).client = client;
  return service;
}

const notFound = new DropboxResponseError(
  409,
  {},
  {
    error_summary: 'path/not_found/..',
  },
);

describe('DropboxService', () => {
  it('returns null for a missing file', async () => {
    const service = makeService({
      filesDownload: vi.fn().mockRejectedValue(notFound),
    });
    await expect(service.downloadFile('/missing')).resolves.toBeNull();
  });

  it('rethrows other download errors', async () => {
    const service = makeService({
      filesDownload: vi.fn().mockRejectedValue(new Error('network down')),
    });
    await expect(service.downloadFile('/file')).rejects.toThrow('network down');
  });

  it('returns no files for a missing folder', async () => {
    const service = makeService({
      filesListFolder: vi.fn().mockRejectedValue(notFound),
    });
    await expect(service.listFiles('/missing')).resolves.toEqual([]);
  });

  it('rethrows other list errors', async () => {
    const service = makeService({
      filesListFolder: vi
        .fn()
        .mockRejectedValue(new DropboxResponseError(500, {}, {})),
    });
    await expect(service.listFiles('/folder')).rejects.toBeInstanceOf(
      DropboxResponseError,
    );
  });
});

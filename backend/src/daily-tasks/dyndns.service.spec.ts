import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DynDnsService } from './dyndns.service';

const UPDATE_URL = 'https://dyndns.example/update?token=secret-token';

function makeService(url: string | undefined) {
  return new DynDnsService({ get: () => url } as never);
}

function answer(body: string, status = 200) {
  return vi.fn(() => Promise.resolve(new Response(body, { status })));
}

describe('DynDnsService', () => {
  let logs: string[];

  beforeEach(() => {
    logs = [];
    const record = (message: unknown) => logs.push(String(message));
    vi.spyOn(Logger.prototype, 'log').mockImplementation(record);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(record);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('does nothing without DYNDNS_UPDATE_URL', async () => {
    const fetchMock = answer('good');
    vi.stubGlobal('fetch', fetchMock);
    await makeService(undefined).run();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('calls the update URL', async () => {
    const fetchMock = answer('good 203.0.113.7');
    vi.stubGlobal('fetch', fetchMock);
    await makeService(UPDATE_URL).run();
    expect(fetchMock).toHaveBeenCalledWith(UPDATE_URL, expect.anything());
  });

  it.each(['badauth', 'nohost', 'KO', '911'])(
    'fails on the error answer %s despite status 200',
    async (body) => {
      vi.stubGlobal('fetch', answer(body));
      await expect(makeService(UPDATE_URL).run()).rejects.toThrow(body);
    },
  );

  it('fails on an error status', async () => {
    vi.stubGlobal('fetch', answer('Unauthorized', 401));
    await expect(makeService(UPDATE_URL).run()).rejects.toThrow('status 401');
  });

  it('logs only changes and never the URL with its token', async () => {
    const service = makeService(UPDATE_URL);
    vi.stubGlobal('fetch', answer('good 203.0.113.7'));
    await service.runScheduled();
    await service.runScheduled();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(
        new TypeError('fetch failed', {
          cause: new Error('getaddrinfo ENOTFOUND dyndns.example'),
        }),
      ),
    );
    await service.runScheduled();
    await service.runScheduled();
    vi.stubGlobal('fetch', answer('nochg 203.0.113.7'));
    await service.runScheduled();

    expect(logs).toEqual([
      'Dynamic DNS update succeeded: "good 203.0.113.7"',
      'Dynamic DNS update failed: fetch failed: getaddrinfo ENOTFOUND dyndns.example',
      'Dynamic DNS update succeeded: "nochg 203.0.113.7"',
    ]);
    expect(logs.join('\n')).not.toContain('secret-token');
  });
});

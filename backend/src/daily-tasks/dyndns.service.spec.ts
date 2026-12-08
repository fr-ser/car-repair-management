import { Logger } from '@nestjs/common';
import { resolve4 } from 'node:dns/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DNSEXIT_UPDATE_URL,
  DynDnsService,
  PUBLIC_IP_URL,
} from './dyndns.service';

vi.mock('node:dns/promises', () => ({ resolve4: vi.fn() }));

const API_KEY = 'secret-key';
const HOST = 'example.run.place';

function makeService(config: Record<string, string | undefined>) {
  return new DynDnsService({ get: (name: string) => config[name] } as never);
}

const configured = () =>
  makeService({ DYNDNS_API_KEY: API_KEY, DYNDNS_HOST: HOST });

describe('DynDnsService', () => {
  let logs: string[];
  let publicIp: string;
  let dnsExitAnswer: { body: string; status: number };
  let fetchMock: ReturnType<typeof vi.fn>;

  const updateCalls = () =>
    fetchMock.mock.calls.filter(([url]) =>
      String(url).startsWith(DNSEXIT_UPDATE_URL),
    );

  beforeEach(() => {
    logs = [];
    const record = (message: unknown) => logs.push(String(message));
    vi.spyOn(Logger.prototype, 'log').mockImplementation(record);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(record);

    publicIp = '203.0.113.7';
    dnsExitAnswer = { body: '{"code":0,"message":"Success"}', status: 200 };
    vi.mocked(resolve4).mockResolvedValue(['198.51.100.1']);
    fetchMock = vi.fn((url: string) =>
      Promise.resolve(
        url === PUBLIC_IP_URL
          ? new Response(publicIp)
          : new Response(dnsExitAnswer.body, { status: dnsExitAnswer.status }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('does nothing without DYNDNS_API_KEY and DYNDNS_HOST', async () => {
    await makeService({}).run();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends the host and the public IP to DNSExit like curl -d', async () => {
    await configured().run();

    expect(updateCalls()).toHaveLength(1);
    const [url, init] = updateCalls()[0] as [string, RequestInit];
    expect(url).toBe(`${DNSEXIT_UPDATE_URL}?apikey=${API_KEY}`);
    expect(init.method).toBe('POST');
    expect((init.body as URLSearchParams).toString()).toBe(
      `host=${HOST}&ip=203.0.113.7`,
    );
  });

  it('sends no update when the host already points to the public IP', async () => {
    vi.mocked(resolve4).mockResolvedValue([publicIp]);
    await configured().run();
    expect(updateCalls()).toHaveLength(0);
  });

  it('sends an update when the host does not resolve', async () => {
    vi.mocked(resolve4).mockRejectedValue(new Error('ENOTFOUND'));
    await configured().run();
    expect(updateCalls()).toHaveLength(1);
  });

  it('updates again only when the public IP changes', async () => {
    const service = configured();
    await service.run();
    await service.run();
    expect(updateCalls()).toHaveLength(1);

    publicIp = '203.0.113.8';
    await service.run();
    expect(updateCalls()).toHaveLength(2);
    expect(logs).toEqual([
      `Dynamic DNS: ${HOST} updated from 198.51.100.1 to 203.0.113.7`,
      `Dynamic DNS: ${HOST} updated from 203.0.113.7 to 203.0.113.8`,
    ]);
  });

  it.each([
    ['an error code', '{"code":2,"message":"Invalid API Key"}', 200],
    ['an error status', 'Internal Server Error', 500],
  ])('fails on %s and retries next time', async (_, body, status) => {
    dnsExitAnswer = { body, status };
    const service = configured();
    await expect(service.run()).rejects.toThrow(`status ${status}`);

    dnsExitAnswer = { body: '{"code":0}', status: 200 };
    await service.run();
    expect(updateCalls()).toHaveLength(2);
  });

  it('accepts the code for an unchanged IP address', async () => {
    dnsExitAnswer = {
      body: '{"code":1,"message":"IP not changed"}',
      status: 200,
    };
    await expect(configured().run()).resolves.toBeUndefined();
  });

  it('fails when the public IP cannot be read', async () => {
    publicIp = '<html>error</html>';
    await expect(configured().run()).rejects.toThrow('public IP lookup');
    expect(updateCalls()).toHaveLength(0);
  });

  it('logs a failure once until it recovers and never the API key', async () => {
    dnsExitAnswer = {
      body: `{"code":2,"message":"Invalid API Key ${API_KEY}"}`,
      status: 200,
    };
    const service = configured();
    await service.runScheduled();
    await service.runScheduled();
    dnsExitAnswer = { body: '{"code":0}', status: 200 };
    await service.runScheduled();

    expect(logs).toHaveLength(2);
    expect(logs[0]).toContain('Dynamic DNS update failed');
    expect(logs[1]).toContain('updated from 198.51.100.1 to 203.0.113.7');
    expect(logs.join('\n')).not.toContain(API_KEY);
  });
});

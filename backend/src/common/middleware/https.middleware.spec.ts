import express from 'express';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { type Server, request } from 'node:http';
import { type AddressInfo, connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  ACME_CHALLENGE_PATH,
  acmeChallengeMiddleware,
  httpsRedirectMiddleware,
} from './https.middleware';

const config = vi.hoisted(() => ({
  USE_HTTPS: true,
  HTTPS_PUBLIC_PORT: 443,
  STATIC_FILE_ROOT: '',
}));

vi.mock('@/src/config', () => ({ getConfig: () => config }));

describe('HTTPS middlewares', () => {
  let server: Server;
  let port: number;
  let staticRoot: string;

  beforeAll(async () => {
    staticRoot = mkdtempSync(join(tmpdir(), 'acme-'));
    mkdirSync(join(staticRoot, ACME_CHALLENGE_PATH), { recursive: true });
    writeFileSync(join(staticRoot, ACME_CHALLENGE_PATH, 'token'), 'proof');
    config.STATIC_FILE_ROOT = staticRoot;

    const app = express();
    app.use(ACME_CHALLENGE_PATH, acmeChallengeMiddleware);
    app.use(httpsRedirectMiddleware);
    app.get('/{*path}', (_req, res) => {
      res.send('app');
    });
    server = await new Promise((resolve) => {
      const instance = app.listen(0, () => resolve(instance));
    });
    port = (server.address() as AddressInfo).port;
  });

  afterAll(() => {
    server.close();
    rmSync(staticRoot, { recursive: true });
  });

  beforeEach(() => {
    config.USE_HTTPS = true;
    config.HTTPS_PUBLIC_PORT = 443;
  });

  // fetch does not allow setting the Host header
  const get = (path: string, host: string) =>
    new Promise<{ status?: number; location?: string; text: string }>(
      (resolve, reject) => {
        request({ port, path, headers: { host } }, (response) => {
          let text = '';
          response.on('data', (chunk: Buffer) => (text += chunk.toString()));
          response.on('end', () =>
            resolve({
              status: response.statusCode,
              location: response.headers.location,
              text,
            }),
          );
        })
          .on('error', reject)
          .end();
      },
    );

  it('redirects requests for a host name to HTTPS', async () => {
    const response = await get('/orders?search=a', 'example.com');
    expect(response.status).toBe(301);
    expect(response.location).toBe('https://example.com/orders?search=a');
  });

  it('redirects to the public HTTPS port and drops the HTTP port', async () => {
    config.HTTPS_PUBLIC_PORT = 8443;
    const response = await get('/api/clients', 'example.com:8080');
    expect(response.location).toBe('https://example.com:8443/api/clients');
  });

  it.each(['192.168.178.20', '192.168.178.20:8080', '[::1]:8080'])(
    'keeps requests to the IP address %s on plain HTTP',
    async (host) => {
      const response = await get('/orders', host);
      expect(response.status).toBe(200);
      expect(response.text).toBe('app');
    },
  );

  // HTTP/1.0 allows leaving out the Host header (Node.js answers 400 to HTTP/1.1 without one), and scanners do
  it('passes HTTP/1.0 requests without a Host header on to the app', async () => {
    const response = await new Promise<string>((resolve, reject) => {
      let text = '';
      const socket = connect(port, 'localhost', () => {
        socket.end('GET /admin/config.php HTTP/1.0\r\n\r\n');
      });
      socket
        .on('data', (chunk) => (text += chunk.toString()))
        .on('end', () => resolve(text))
        .on('error', reject);
    });
    expect(response).toMatch(/^HTTP\/1\.1 200 /);
    expect(response).toMatch(/\r\n\r\napp$/);
  });

  it('does not redirect without USE_HTTPS', async () => {
    config.USE_HTTPS = false;
    const response = await get('/orders', 'example.com');
    expect(response.status).toBe(200);
  });

  it('serves ACME challenges over plain HTTP', async () => {
    const response = await get(`${ACME_CHALLENGE_PATH}/token`, 'example.com');
    expect(response.status).toBe(200);
    expect(response.text).toBe('proof');
  });

  it('answers 404 for unknown ACME challenges instead of the app', async () => {
    const response = await get(`${ACME_CHALLENGE_PATH}/missing`, 'example.com');
    expect(response.status).toBe(404);
    const listing = await get(`${ACME_CHALLENGE_PATH}/`, 'example.com');
    expect(listing.status).toBe(404);
  });
});

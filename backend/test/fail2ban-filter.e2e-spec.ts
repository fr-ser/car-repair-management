import { INestApplication, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ExpressAdapter } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { configureApp, createExpressServer } from '@/src/app-setup';
import { AppModule } from '@/src/app.module';
import { AuthService } from '@/src/auth/auth.service';
import { AppLogger } from '@/src/common/app-logger';
import { initRequestLogger } from '@/src/common/middleware/request-logger';
import { AUTH_JWT_COOKIE_KEY, getConfig } from '@/src/config';

/** The fail2ban filter of the jails that block IP addresses after too many rejected requests (see deployment-car-repair/README.md) */
const FILTER_PATH = path.join(
  __dirname,
  '../../deployment-car-repair/fail2ban/filter.d/car-repair.conf',
);

/** The value of the filter parameter `mode`, which selects the requests of a jail */
type FilterMode = 'login' | 'scanner' | 'non-browser';

/** A one-line setting of the filter, e.g. `datepattern`, with `%%` unescaped and references like `%(_start)s` resolved */
function readFilterSetting(name: string): string {
  const line = fs
    .readFileSync(FILTER_PATH, 'utf8')
    .split('\n')
    .find((text) => text.startsWith(`${name} `));
  expect(line, `no setting ${name} in the filter`).toBeDefined();
  return line!
    .replace(/^\S+\s*=\s*/, '')
    .replace(/%\(([\w-]+)\)s/g, (_, reference: string) =>
      readFilterSetting(reference),
    )
    .replaceAll('%%', '%');
}

/**
 * The `failregex` of the filter in the given mode as a JavaScript regular expression.
 * fail2ban replaces `<HOST>` with an IP address pattern that also accepts the `::ffff:` prefix
 * of IPv4 addresses on a dual-stack socket, as Node logs them.
 */
function readFailRegex(mode: FilterMode): RegExp {
  // fail2ban replaces the tag with the setting of the mode
  expect(readFilterSetting('failregex')).toBe('<failregex-<mode>>');
  return new RegExp(
    readFilterSetting(`failregex-${mode}`).replace(
      '<HOST>',
      '(?:::f{4,6}:)?(?<host>[0-9a-fA-F.:]+)',
    ),
  );
}

/**
 * The `datepattern` of the filter as a JavaScript regular expression, whose first group is the date.
 * Like fail2ban, a pattern that is not anchored to the start of the line needs a word boundary before the date.
 */
function readDateRegex(): RegExp {
  let pattern = readFilterSetting('datepattern')
    .replace('%Y', '\\d{4}')
    .replace(/%[mdHMS]/g, '\\d\\d')
    .replace('%f', '\\d+')
    .replace('%z', '[+-]\\d\\d:?\\d\\d');
  if (!pattern.includes('(')) pattern = `(${pattern})`;
  if (!pattern.startsWith('^')) pattern = `\\b${pattern}`;
  return new RegExp(pattern, 'd');
}

// eslint-disable-next-line no-control-regex
const COLOR_CODES = /\x1b\[[\d;]*m/g;

/** The address fail2ban would ban for the log line, or `undefined` if the filter in that mode does not match */
function getBannedHost(
  line: string,
  mode: FilterMode = 'login',
): string | undefined {
  // without a date fail2ban counts no failure
  // with the flag `d`, the match has the start and end of each group
  const date = readDateRegex().exec(line) as
    (RegExpExecArray & { indices: [number, number][] }) | null;
  expect(date, `no date in ${JSON.stringify(line)}`).not.toBeNull();
  // fail2ban matches the failregex on the line without the date
  const [start, end] = date!.indices[1];
  const withoutDate = line.slice(0, start) + line.slice(end);
  return readFailRegex(mode).exec(withoutDate)?.groups?.host;
}

type RequestOptions = {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
};

function basic(userName: string, password: string) {
  return `Basic ${Buffer.from(`${userName}:${password}`).toString('base64')}`;
}

describe('fail2ban filter', () => {
  let app: INestApplication;
  const env = (name: string) => app.get(ConfigService).getOrThrow<string>(name);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication(
      new ExpressAdapter(createExpressServer()),
    );
    configureApp(app);
    await app.init();
    await app.listen(env('PORT'));
    // like main.ts, so the lines are those of the log file: colored, as PM2 writes them too
    // (after the start, which the testing module logs with its own logger)
    Logger.overrideLogger(new AppLogger({ colors: true }));
    initRequestLogger(new Logger('HTTP'));
  });

  afterAll(async () => {
    await app.close();
    // silent again, like src/test-setup.ts
    Logger.overrideLogger([]);
  });

  /** Sends a request with only the given headers (`fetch` would add `Accept-Language`, which marks a browser) */
  function send(
    url: string,
    { method = 'GET', headers = {}, body }: RequestOptions,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = http.request(
        `http://localhost:${env('PORT')}${url}`,
        { method, headers },
        (response) => {
          response.resume();
          response.on('end', resolve);
        },
      );
      request.on('error', reject);
      request.end(body);
    });
  }

  /** The request log line written for the request, which must be the only request at that time */
  async function getRequestLogLine(
    url: string,
    options: RequestOptions = {},
  ): Promise<string> {
    const lines: string[] = [];
    const write = vi
      .spyOn(process.stdout, 'write')
      .mockImplementation((chunk) => {
        if (String(chunk).includes('[HTTP]')) {
          lines.push(String(chunk).trimEnd());
        }
        return true;
      });
    await send(url, options);
    // morgan writes when the response has finished
    await vi.waitFor(() => expect(lines).toHaveLength(1));
    write.mockRestore();
    return lines[0];
  }

  /** Runs the request like on the production machine, which rejects requests without browser headers before the auth guard */
  async function blockingNonBrowsers<T>(request: () => Promise<T>) {
    const config = getConfig();
    config.BLOCK_NON_BROWSERS = true;
    try {
      return await request();
    } finally {
      config.BLOCK_NON_BROWSERS = false;
    }
  }

  const signIn = (password: string, headers: Record<string, string> = {}) =>
    getRequestLogLine('/api/auth/sign-in', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ userName: env('USERNAME'), password }),
    });

  it('matches a failed sign-in with the address of the client', async () => {
    const line = await signIn('wrong', { 'Accept-Language': 'de' });

    expect(line).toContain('status:401');
    expect(getBannedHost(line)).toMatch(/^(127\.0\.0\.1|::1)$/);
    // also without colors (e.g. with NO_COLOR)
    expect(getBannedHost(line.replace(COLOR_CODES, ''))).toBeDefined();
  });

  it('matches a failed sign-in of a non-browser', async () => {
    const line = await signIn('wrong');

    expect(line).toContain('[non-browser]');
    expect(getBannedHost(line)).toBeDefined();
  });

  it('matches wrong Basic auth on the debug endpoints', async () => {
    const line = await getRequestLogLine('/api/logs', {
      headers: { Authorization: basic(env('DIAGNOSTICS_USERNAME'), 'wrong') },
    });

    expect(line).toContain('status:401');
    expect(getBannedHost(line)).toBeDefined();
  });

  it('ignores a successful sign-in', async () => {
    const line = await signIn(env('PASSWORD'), { 'Accept-Language': 'de' });

    expect(line).toContain('status:201');
    expect(getBannedHost(line)).toBeUndefined();
  });

  it('ignores an expired or invalid login cookie', async () => {
    const line = await getRequestLogLine('/api/orders', {
      headers: { Cookie: `${AUTH_JWT_COOKIE_KEY}=expired` },
    });

    expect(line).toContain(' invalid-token GET /api/orders - status:401 ');
    expect(getBannedHost(line)).toBeUndefined();
  });

  it('ignores requests without credentials', async () => {
    const line = await getRequestLogLine('/api/orders');

    expect(line).toContain('status:401');
    expect(getBannedHost(line)).toBeUndefined();
  });

  it('ignores the right Basic auth of the diagnostics user on a route without Basic auth', async () => {
    const line = await getRequestLogLine('/api/clients', {
      headers: {
        Authorization: basic(
          env('DIAGNOSTICS_USERNAME'),
          env('DIAGNOSTICS_PASSWORD'),
        ),
      },
    });

    expect(line).toContain('status:401');
    expect(getBannedHost(line)).toBeUndefined();
  });

  it('ignores the requests of a signed-in user', async () => {
    const token = await app.get(AuthService).getSignedToken(env('USERNAME'));
    const line = await getRequestLogLine('/api/orders', {
      headers: { Cookie: `${AUTH_JWT_COOKIE_KEY}=${token}` },
    });

    expect(line).toContain('status:200');
    expect(getBannedHost(line)).toBeUndefined();
  });

  it('counts rejected logins without a mode', () => {
    expect(readFilterSetting('mode')).toBe('login');
  });

  describe('in the scanner mode', () => {
    it('matches requests for paths of known attacks, also without browser headers', async () => {
      const line = await blockingNonBrowsers(() => getRequestLogLine('/.env'));

      expect(line).toContain('[scanner]');
      expect(getBannedHost(line, 'scanner')).toMatch(/^(127\.0\.0\.1|::1)$/);
      expect(
        getBannedHost(line.replace(COLOR_CODES, ''), 'scanner'),
      ).toBeDefined();
      // they are no failed logins
      expect(getBannedHost(line)).toBeUndefined();
    });

    it('matches them also from a browser', async () => {
      const line = await getRequestLogLine('/wp-login.php', {
        headers: { 'Accept-Language': 'de' },
      });

      expect(getBannedHost(line, 'scanner')).toBeDefined();
    });

    it('ignores other rejected requests', async () => {
      const line = await getRequestLogLine('/api/orders');

      expect(line).toContain('status:401');
      expect(getBannedHost(line, 'scanner')).toBeUndefined();
    });
  });

  describe('in the non-browser mode', () => {
    it('matches rejected requests without browser headers', async () => {
      const line = await blockingNonBrowsers(() =>
        getRequestLogLine('/robots.txt'),
      );

      expect(line).toContain('[non-browser]');
      expect(line).toContain('status:401');
      expect(getBannedHost(line, 'non-browser')).toMatch(
        /^(127\.0\.0\.1|::1)$/,
      );
      expect(
        getBannedHost(line.replace(COLOR_CODES, ''), 'non-browser'),
      ).toBeDefined();
      expect(getBannedHost(line)).toBeUndefined();
    });

    it('ignores the failed logins of a non-browser, which the login mode counts', async () => {
      // the browser check lets through only the Basic auth of the diagnostics user, so a failed sign-in
      // of a non-browser only reaches the app if it does not block non-browsers
      const line = await signIn('wrong');

      expect(line).toContain('[non-browser]');
      expect(getBannedHost(line, 'non-browser')).toBeUndefined();
    });

    it('ignores scanners and rejected requests of browsers', async () => {
      const scanner = await blockingNonBrowsers(() =>
        getRequestLogLine('/.env'),
      );
      const browser = await blockingNonBrowsers(() =>
        getRequestLogLine('/api/orders', {
          headers: { 'Accept-Language': 'de' },
        }),
      );

      expect(browser).toContain('status:401');
      expect(getBannedHost(scanner, 'non-browser')).toBeUndefined();
      expect(getBannedHost(browser, 'non-browser')).toBeUndefined();
    });

    it('ignores the diagnostics user, whose Basic auth lets it through', async () => {
      const line = await blockingNonBrowsers(() =>
        getRequestLogLine('/api/logs', {
          headers: {
            Authorization: basic(
              env('DIAGNOSTICS_USERNAME'),
              env('DIAGNOSTICS_PASSWORD'),
            ),
          },
        }),
      );

      expect(line).toContain('status:200');
      expect(getBannedHost(line, 'non-browser')).toBeUndefined();
    });
  });
});

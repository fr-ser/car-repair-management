import { Logger } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  Fail2banClient,
  JAIL_ORDER,
  MAX_DETAILED_BANS,
  getFail2banStatus,
  parseBannedIps,
  parseBans,
  parseDuration,
  parseJailConfigs,
  parseJailNames,
} from './fail2ban.service';

// output of fail2ban-client 1.0.2
const STATUS =
  'Status\n|- Number of jail:\t2\n`- Jail list:\tcar-repair, sshd\n';
const SSHD_STATUS = [
  'Status for the jail: sshd',
  '|- Filter',
  '|  |- Currently failed:\t2',
  '|  |- Total failed:\t7',
  '|  `- Journal matches:\t_SYSTEMD_UNIT=sshd.service + _COMM=sshd',
  '`- Actions',
  '   |- Currently banned:\t1',
  '   |- Total banned:\t3',
  '   `- Banned IP list:\t203.0.113.5',
  '',
].join('\n');
const SSHD_BANS =
  '203.0.113.5 \t2026-12-17 10:20:01 + 7200 = 2026-12-17 12:20:01\n';
const CAR_REPAIR_STATUS = SSHD_STATUS.replace('sshd', 'car-repair')
  .replace('Currently banned:\t1', 'Currently banned:\t0')
  .replace('203.0.113.5', '')
  .replace('Currently failed:\t2', 'Currently failed:\t0')
  .replace('Total failed:\t7', 'Total failed:\t1')
  .replace('Total banned:\t3', 'Total banned:\t0');

// a part of the output of fail2ban-client -d
const CONFIG = [
  "['set', 'syslogsocket', 'auto']",
  "['add', 'sshd', 'systemd']",
  "['set', 'sshd', 'usedns', 'warn']",
  "['set', 'sshd', 'maxretry', 5]",
  "['set', 'sshd', 'maxmatches', 5]",
  "['set', 'sshd', 'findtime', '1h']",
  "['set', 'sshd', 'bantime', '1h']",
  "['set', 'sshd', 'bantime.increment', True]",
  "['set', 'sshd', 'bantime.maxtime', '1w']",
  "['set', 'sshd', 'ignorecommand', '']",
  "['set', 'sshd', 'addignoreip', '127.0.0.1/8', '::1']",
  "['add', 'car-repair', 'polling']",
  "['set', 'car-repair', 'maxretry', 10]",
  "['set', 'car-repair', 'findtime', '1d 12h']",
  "['set', 'car-repair', 'bantime', '-1']",
  "['set', 'car-repair', 'addignoreip']",
  "['start', 'sshd']",
  '',
].join('\n');
const SSHD_CONFIG = {
  maxRetry: 5,
  findTime: 3600,
  banTime: 3600,
  banTimeIncrement: true,
  maxBanTime: 604800,
  ignoredIps: ['127.0.0.1/8', '::1'],
};
const CAR_REPAIR_CONFIG = {
  maxRetry: 10,
  findTime: 36 * 3600,
  banTime: null,
  banTimeIncrement: false,
  maxBanTime: null,
  ignoredIps: [],
};

/** fail2ban prints the local time of the server; the expected values follow the time zone of the test */
function localTime(hours: number, minutes: number, seconds: number) {
  return new Date(2026, 11, 17, hours, minutes, seconds);
}

/** A client that answers like a running fail2ban with the jails above */
function fakeClient(outputs: Record<string, string>): Fail2banClient {
  return (args) => {
    const output = outputs[args.join(' ')];
    if (output === undefined) {
      return Promise.reject(
        new Error(`Unexpected fail2ban-client ${args.join(' ')}`),
      );
    }
    return Promise.resolve(output);
  };
}

describe('parseJailNames', () => {
  it('reads the jail list', () => {
    expect(parseJailNames(STATUS)).toEqual(['car-repair', 'sshd']);
  });

  it('returns no jails for an empty list', () => {
    expect(
      parseJailNames('Status\n|- Number of jail:\t0\n`- Jail list:\t\n'),
    ).toEqual([]);
  });

  it('fails on unexpected output', () => {
    expect(() => parseJailNames('something else')).toThrow('Unexpected output');
  });
});

describe('parseBannedIps', () => {
  it('reads the IP addresses', () => {
    const output = SSHD_STATUS.replace(
      '203.0.113.5',
      '203.0.113.5 2001:db8::9',
    );
    expect(parseBannedIps(output)).toEqual(['203.0.113.5', '2001:db8::9']);
  });

  it('returns no addresses for an empty list', () => {
    expect(parseBannedIps(CAR_REPAIR_STATUS)).toEqual([]);
  });

  it('fails on unexpected output', () => {
    expect(() => parseBannedIps('something else')).toThrow(
      'No "Banned IP list"',
    );
  });
});

describe('parseBans', () => {
  it('reads the IP addresses with the start and end of their bans', () => {
    const output = [
      '198.51.100.7 \t2026-12-17 10:41:26 + 600 = 2026-12-17 10:51:26',
      '2001:db8::9 \t2026-12-17 10:41:26 + 1200 = 2026-12-17 11:01:26',
      '',
    ].join('\n');
    expect(parseBans(output)).toEqual([
      {
        ip: '198.51.100.7',
        bannedSince: localTime(10, 41, 26),
        bannedUntil: localTime(10, 51, 26),
      },
      {
        ip: '2001:db8::9',
        bannedSince: localTime(10, 41, 26),
        bannedUntil: localTime(11, 1, 26),
      },
    ]);
  });

  it('reads a permanent ban', () => {
    const output =
      '203.0.113.5 \t2026-12-17 10:20:01 + -1 = 9999-12-31 23:59:59\n';
    expect(parseBans(output)).toEqual([
      {
        ip: '203.0.113.5',
        bannedSince: localTime(10, 20, 1),
        bannedUntil: null,
      },
    ]);
  });

  it('returns no bans for empty output', () => {
    // printed if the last ban ended since the status was read
    expect(parseBans('\n')).toEqual([]);
  });

  it('fails on an unexpected line', () => {
    expect(() => parseBans('203.0.113.5')).toThrow('Unexpected ban');
  });
});

describe('parseDuration', () => {
  it.each([
    ['600', 600],
    ['90m', 5400],
    ['1h', 3600],
    ['1d 12h', 129600],
    ['1h30m', 5400],
    ['2 weeks', 1209600],
    ['1mo', 2629800],
    ['-1', null],
  ])('reads %s', (text, seconds) => {
    expect(parseDuration(text)).toBe(seconds);
  });

  it.each(['', '1x', 'h', '1h * 2'])('fails on %j', (text) => {
    expect(() => parseDuration(text)).toThrow('Unexpected duration');
  });
});

describe('parseJailConfigs', () => {
  it('reads the configuration of every jail', () => {
    expect(Object.fromEntries(parseJailConfigs(CONFIG))).toEqual({
      sshd: SSHD_CONFIG,
      'car-repair': CAR_REPAIR_CONFIG,
    });
  });

  it('reads an empty longest ban as no limit', () => {
    const output = CONFIG.replace(
      "'bantime.maxtime', '1w'",
      "'bantime.maxtime', ''",
    );
    expect(parseJailConfigs(output).get('sshd')?.maxBanTime).toBeNull();
  });

  it('fails without a required option', () => {
    const output = CONFIG.replace("['set', 'sshd', 'findtime', '1h']", '');
    expect(() => parseJailConfigs(output)).toThrow(
      'No "findtime" of the jail sshd',
    );
  });
});

describe('getFail2banStatus', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the counters, bans and configuration of every jail', async () => {
    const client = fakeClient({
      status: STATUS,
      '-d': CONFIG,
      'status sshd': SSHD_STATUS,
      'get sshd banip --with-time': SSHD_BANS,
      // without bans there is no need to ask for their times
      'status car-repair': CAR_REPAIR_STATUS,
    });
    expect(await getFail2banStatus(client)).toEqual({
      state: 'running',
      jails: [
        {
          name: 'car-repair',
          currentlyFailed: 0,
          totalFailed: 1,
          totalBanned: 0,
          bannedIps: [],
          bans: [],
          config: CAR_REPAIR_CONFIG,
        },
        {
          name: 'sshd',
          currentlyFailed: 2,
          totalFailed: 7,
          totalBanned: 3,
          bannedIps: ['203.0.113.5'],
          bans: [
            {
              ip: '203.0.113.5',
              bannedSince: localTime(10, 20, 1),
              bannedUntil: localTime(12, 20, 1),
            },
          ],
          config: SSHD_CONFIG,
        },
      ],
    });
  });

  it('returns the status without the configuration if it cannot be read', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockReturnValue();
    const status = await getFail2banStatus(
      // without output for -d
      fakeClient({
        status: STATUS,
        'status sshd': CAR_REPAIR_STATUS,
        'status car-repair': CAR_REPAIR_STATUS,
      }),
    );
    expect(status).toMatchObject({
      state: 'running',
      jails: [
        { name: 'car-repair', totalFailed: 1, config: null },
        { name: 'sshd', totalFailed: 1, config: null },
      ],
    });
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      'The configuration of fail2ban could not be read: Unexpected fail2ban-client -d',
    );
  });

  it('returns only the addresses of a jail with many bans, without asking for the times', async () => {
    const ips = Array.from(
      { length: MAX_DETAILED_BANS + 1 },
      (_, i) => `203.0.113.${i}`,
    );
    const getStatus = (bannedIps: string[]) =>
      getFail2banStatus(
        fakeClient({
          status: 'Status\n|- Number of jail:\t1\n`- Jail list:\tsshd\n',
          '-d': CONFIG,
          'status sshd': SSHD_STATUS.replace(
            '203.0.113.5',
            bannedIps.join(' '),
          ),
          ...(bannedIps.length <= MAX_DETAILED_BANS && {
            'get sshd banip --with-time': bannedIps
              .map((ip) => SSHD_BANS.replace('203.0.113.5', ip))
              .join(''),
          }),
        }),
      );

    expect(await getStatus(ips)).toMatchObject({
      jails: [{ bannedIps: ips, bans: null }],
    });
    const fewer = ips.slice(1);
    expect(await getStatus(fewer)).toMatchObject({
      jails: [{ bannedIps: fewer, bans: fewer.map((ip) => ({ ip })) }],
    });
  });

  it('lists the login jails before the scanner jails and unknown jails last', async () => {
    const names = [
      'car-repair',
      'car-repair-non-browser',
      'car-repair-scanner',
      'nginx',
      'sshd',
    ];
    const outputs: Record<string, string> = {
      status: `Status\n|- Number of jail:\t5\n\`- Jail list:\t${names.join(', ')}\n`,
      '-d': CONFIG,
    };
    for (const name of names) {
      outputs[`status ${name}`] = CAR_REPAIR_STATUS;
    }
    const result = await getFail2banStatus(fakeClient(outputs));
    expect(
      result.state === 'running' && result.jails.map((jail) => jail.name),
    ).toEqual([
      'car-repair',
      'sshd',
      'car-repair-scanner',
      'car-repair-non-browser',
      'nginx',
    ]);
  });

  it('orders every jail of jail.local', () => {
    const jailLocal = readFileSync(
      join(__dirname, '../../../deployment-car-repair/fail2ban/jail.local'),
      'utf8',
    );
    const jails = [...jailLocal.matchAll(/^\[(.+)\]$/gm)]
      .map((section) => section[1])
      .filter((name) => name !== 'DEFAULT');
    expect([...jails].sort()).toEqual([...JAIL_ORDER].sort());
  });

  it('reports that fail2ban is not installed', async () => {
    const client: Fail2banClient = () =>
      Promise.reject(
        Object.assign(new Error('fail2ban-client is not on the PATH'), {
          code: 'ENOENT',
        }),
      );
    expect(await getFail2banStatus(client)).toEqual({
      state: 'not_installed',
    });
  });

  it('reports why fail2ban does not answer, without the prefix of its log line', async () => {
    const stderr =
      '2026-12-17 09:53:46,143 fail2ban                [2098384]: ERROR   ' +
      'Failed to access socket path: /var/run/fail2ban/fail2ban.sock. Is fail2ban running?\n';
    const client: Fail2banClient = () =>
      Promise.reject(
        Object.assign(new Error('Command failed'), { code: 255, stderr }),
      );
    expect(await getFail2banStatus(client)).toEqual({
      state: 'not_running',
      detail:
        'Failed to access socket path: /var/run/fail2ban/fail2ban.sock. Is fail2ban running?',
    });
  });

  it('reports that sudo does not allow the app to run fail2ban-client', async () => {
    const client: Fail2banClient = () =>
      Promise.reject(
        Object.assign(new Error('Command failed'), {
          code: 1,
          stderr: 'sudo: a password is required\n',
        }),
      );
    expect(await getFail2banStatus(client)).toEqual({
      state: 'not_running',
      detail: 'sudo: a password is required',
    });
  });

  it('reports a client that does not answer in time', async () => {
    const client: Fail2banClient = () =>
      Promise.reject(
        Object.assign(new Error('Command failed'), {
          killed: true,
          stderr: '',
        }),
      );
    expect(await getFail2banStatus(client)).toEqual({
      state: 'not_running',
      detail: 'fail2ban-client did not answer within 10 seconds',
    });
  });
});

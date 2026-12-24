import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  Fail2banClient,
  JAIL_ORDER,
  MAX_DETAILED_BANS,
  getFail2banStatus,
  parseBannedIps,
  parseBans,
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

describe('getFail2banStatus', () => {
  it('returns the counters and bans of every jail', async () => {
    const client = fakeClient({
      status: STATUS,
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
        },
      ],
    });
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

import { Logger } from '@nestjs/common';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  Fail2banClient,
  JAIL_ORDER,
  MAX_DETAILED_BANS,
  getFail2banStatus,
} from './fail2ban.service';

/** The output of fail2ban-client 1.0.2 for a jail with these bans, without the whitespace at its end */
function jailStatus(name: string, bannedIps: string[]): string {
  return [
    `Status for the jail: ${name}`,
    '|- Filter',
    '|  |- Currently failed:\t2',
    '|  |- Total failed:\t7',
    '|  `- Journal matches:\t_SYSTEMD_UNIT=sshd.service + _COMM=sshd',
    '`- Actions',
    `   |- Currently banned:\t${bannedIps.length}`,
    '   |- Total banned:\t12',
    `   \`- Banned IP list:\t${bannedIps.join(' ')}`,
  ]
    .join('\n')
    .trimEnd();
}

function jailList(names: string[]): string {
  return `Status\n|- Number of jail:\t${names.length}\n\`- Jail list:\t${names.join(', ')}\n`;
}

/** A client that answers with these outputs like a running fail2ban */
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

describe('getFail2banStatus', () => {
  /** Like /etc/fail2ban */
  let folder: string;

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'fail2ban-'));
    mkdirSync(join(folder, 'jail.d'));
    writeFileSync(
      join(folder, 'jail.local'),
      [
        '# a comment',
        '[DEFAULT]',
        'bantime  = 1h',
        '',
        '# about SSH',
        '[sshd]',
        'maxretry = 5',
        '[car-repair]',
        '# about the log',
        'logpath  = /logs/app.log',
        '           /logs/other.log',
        'port     = 0:65535',
        '',
      ].join('\n'),
    );
  });

  afterEach(() => {
    rmSync(folder, { recursive: true });
    vi.restoreAllMocks();
  });

  async function getJails(outputs: Record<string, string>) {
    const result = await getFail2banStatus(fakeClient(outputs), folder);
    if (result.state !== 'running') throw new Error(`State ${result.state}`);
    return result.jails;
  }

  it('returns the output of fail2ban for every jail', async () => {
    const sshd = jailStatus('sshd', ['203.0.113.5']);
    const banTimes =
      '203.0.113.5 \t2026-12-17 10:20:01 + 7200 = 2026-12-17 12:20:01';
    const app = jailStatus('car-repair', []);
    const jails = await getJails({
      status: jailList(['car-repair', 'sshd']),
      'status car-repair': `${app}\n`,
      'status sshd': `${sshd}\n`,
      'get sshd banip --with-time': `${banTimes}\n`,
    });
    expect(jails).toMatchObject([
      { name: 'car-repair', status: app },
      { name: 'sshd', status: `${sshd}\n\n${banTimes}` },
    ]);
  });

  it('asks for the times of the bans only if there are few', async () => {
    const ips = Array.from(
      { length: MAX_DETAILED_BANS + 1 },
      (_, i) => `203.0.113.${i}`,
    );
    const getStatus = async (bannedIps: string[]) => {
      const [jail] = await getJails({
        status: jailList(['sshd']),
        'status sshd': jailStatus('sshd', bannedIps),
        'get sshd banip --with-time': 'times',
      });
      return jail.status;
    };
    expect(await getStatus(ips)).toBe(jailStatus('sshd', ips));
    const fewer = ips.slice(1);
    expect(await getStatus(fewer)).toBe(
      `${jailStatus('sshd', fewer)}\n\ntimes`,
    );
  });

  it('returns the default settings and those of the jail, without comments', async () => {
    // like the file with the ports, which only exists on the production machine
    writeFileSync(
      join(folder, 'jail.d/car-repair-ports.local'),
      '[car-repair]\nport = 8080\n',
    );
    // from the fail2ban package
    writeFileSync(
      join(folder, 'jail.d/defaults-debian.conf'),
      '[sshd]\nenabled = true\n',
    );
    const names = ['car-repair', 'sshd', 'nginx'];
    const jails = await getJails({
      status: jailList(names),
      ...Object.fromEntries(
        names.map((name) => [`status ${name}`, jailStatus(name, [])]),
      ),
    });
    expect(jails.map((jail) => jail.settings)).toEqual([
      [
        '[DEFAULT]',
        'bantime  = 1h',
        '',
        '[car-repair]',
        'logpath  = /logs/app.log',
        '           /logs/other.log',
        'port     = 0:65535',
        'port = 8080',
      ].join('\n'),
      '[DEFAULT]\nbantime  = 1h\n\n[sshd]\nmaxretry = 5',
      '[DEFAULT]\nbantime  = 1h',
    ]);
  });

  it('returns the status without the settings if they cannot be read', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockReturnValue();
    rmSync(join(folder, 'jail.local'));
    const status = jailStatus('sshd', []);
    expect(
      await getJails({ status: jailList(['sshd']), 'status sshd': status }),
    ).toEqual([{ name: 'sshd', status, settings: null }]);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(
        'The configuration of fail2ban could not be read',
      ),
    );
  });

  it('returns no jails if there are none', async () => {
    expect(await getJails({ status: jailList([]) })).toEqual([]);
  });

  it('fails on an unexpected list of jails', async () => {
    await expect(getJails({ status: 'something else' })).rejects.toThrow(
      'Unexpected output',
    );
  });

  it('lists the login jails before the scanner jails and unknown jails last', async () => {
    const names = [
      'car-repair',
      'car-repair-non-browser',
      'car-repair-scanner',
      'nginx',
      'sshd',
    ];
    const jails = await getJails({
      status: jailList(names),
      ...Object.fromEntries(
        names.map((name) => [`status ${name}`, jailStatus(name, [])]),
      ),
    });
    expect(jails.map((jail) => jail.name)).toEqual([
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

import { Injectable, Logger } from '@nestjs/common';
import { ExecFileException, execFile } from 'node:child_process';
import { constants } from 'node:fs';
import { access } from 'node:fs/promises';
import { delimiter, join } from 'node:path';

const FAIL2BAN_CLIENT = 'fail2ban-client';

const logger = new Logger('Fail2ban');

/** fail2ban-client is a Python program that starts slowly on the Raspberry Pi, but a hanging one must not keep the request open */
const CLIENT_TIMEOUT_MS = 10_000;

/**
 * The jails of deployment-car-repair/fail2ban/jail.local in the order they are shown:
 * the failed logins to the app and over SSH before the scanners and non-browsers, which ban far more addresses.
 * fail2ban lists its jails alphabetically.
 */
export const JAIL_ORDER = [
  'car-repair',
  'sshd',
  'car-repair-scanner',
  'car-repair-non-browser',
];

/** A jail with more bans, which are mostly scanners, lists only their IP addresses */
export const MAX_DETAILED_BANS = 5;

/** Jails missing from `JAIL_ORDER` come last, in the order of fail2ban (`sort` is stable) */
function getJailRank(name: string): number {
  const rank = JAIL_ORDER.indexOf(name);
  return rank === -1 ? JAIL_ORDER.length : rank;
}

/** An IP address that a fail2ban jail blocks in the firewall */
export type Fail2banBan = {
  ip: string;
  bannedSince: Date;
  /** null for a permanent ban */
  bannedUntil: Date | null;
};

/** When a fail2ban jail bans an IP address and for how long */
export type Fail2banJailConfig = {
  /** Failed logins within `findTime` that lead to a ban */
  maxRetry: number;
  /** The time window in which failed logins count, in seconds */
  findTime: number;
  /** How long a (first) ban lasts, in seconds, or null for permanent bans */
  banTime: number | null;
  /** Whether further bans of the same address last longer each time */
  banTimeIncrement: boolean;
  /** The longest ban that `banTimeIncrement` leads to, in seconds, or null without a limit */
  maxBanTime: number | null;
  /** The IP addresses and networks that are never banned */
  ignoredIps: string[];
};

/** A fail2ban jail, which bans IP addresses after too many failed logins of one kind (e.g. SSH) */
export type Fail2banJail = {
  name: string;
  /** Failed logins within the jail's time window, which count towards a ban */
  currentlyFailed: number;
  /** Failed logins since fail2ban started */
  totalFailed: number;
  /** Bans since fail2ban started */
  totalBanned: number;
  /** The addresses of all current bans */
  bannedIps: string[];
  /** The current bans with their times, or null if there are too many to show each in detail */
  bans: Fail2banBan[] | null;
  /** The configuration of the jail, or null if it could not be read */
  config: Fail2banJailConfig | null;
};

/** fail2ban on the server: not installed (e.g. in development), not running or not reachable, or its jails */
export type Fail2banStatus =
  | { state: 'not_installed' }
  | { state: 'not_running'; detail: string }
  | { state: 'running'; jails: Fail2banJail[] };

/** Runs `fail2ban-client` with the arguments and resolves with its output, or rejects like `execFile` */
export type Fail2banClient = (args: string[]) => Promise<string>;

function execFileText(command: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      { timeout: CLIENT_TIMEOUT_MS },
      (error, stdout, stderr) => {
        // the error keeps what fail2ban-client printed, which says why it failed
        if (error) reject(Object.assign(error as Error, { stderr }));
        else resolve(stdout);
      },
    );
  });
}

async function isOnPath(command: string): Promise<boolean> {
  const directories = (process.env['PATH'] ?? '')
    .split(delimiter)
    .filter((directory) => directory !== '');
  for (const directory of directories) {
    try {
      await access(join(directory, command), constants.X_OK);
      return true;
    } catch {
      // not in this directory
    }
  }
  return false;
}

/**
 * Runs `fail2ban-client` without a shell, so the arguments are passed as they are.
 * Its socket is only open to root, so the app (which runs as a normal user) runs it with `sudo -n`,
 * which the sudoers rule in "fail2ban" in deployment-car-repair/README.md allows for these read-only commands.
 * `-d` only reads the configuration files, which every user may read, and needs no sudo.
 */
export const runFail2banClient: Fail2banClient = async (args) => {
  if (process.getuid?.() === 0) return execFileText(FAIL2BAN_CLIENT, args);
  // sudo would only print that it found no such command: report it like running it directly would
  if (!(await isOnPath(FAIL2BAN_CLIENT))) {
    throw Object.assign(new Error(`${FAIL2BAN_CLIENT} is not on the PATH`), {
      code: 'ENOENT',
    });
  }
  if (args[0] === '-d') return execFileText(FAIL2BAN_CLIENT, args);
  return execFileText('sudo', ['-n', FAIL2BAN_CLIENT, ...args]);
};

/**
 * Why `fail2ban-client` failed, e.g. that fail2ban is not running, from the last line it (or sudo) printed.
 * Its log lines start with a timestamp and the logger (`2026-12-17 09:53:46,143 fail2ban [123]: ERROR   ...`).
 */
function getClientErrorDetail(error: ExecFileException): string {
  if (error.killed) {
    return `${FAIL2BAN_CLIENT} did not answer within ${CLIENT_TIMEOUT_MS / 1000} seconds`;
  }
  const lines = String(error.stderr ?? '')
    .split('\n')
    .filter((line) => line.trim() !== '');
  const lastLine = lines.at(-1);
  if (lastLine === undefined) return error.message;
  return lastLine.replace(/^.*?\b(?:ERROR|WARNING|CRITICAL)\s+/, '').trim();
}

/** The jail names in the output of `fail2ban-client status`, e.g. `` `- Jail list:\tcar-repair, sshd`` */
export function parseJailNames(output: string): string[] {
  const jailList = /Jail list:\s*(.*)$/m.exec(output);
  if (!jailList) {
    throw new Error(`Unexpected output of fail2ban-client status: ${output}`);
  }
  return jailList[1].split(/,\s*/).filter((name) => name !== '');
}

function parseCounter(output: string, label: string): number {
  const counter = new RegExp(`${label}:\\s*(\\d+)`).exec(output);
  if (!counter) {
    throw new Error(
      `No "${label}" in the output of fail2ban-client: ${output}`,
    );
  }
  return Number(counter[1]);
}

/** The IP addresses in the output of `fail2ban-client status <jail>`, e.g. `` `- Banned IP list:\t203.0.113.5 2001:db8::9`` */
export function parseBannedIps(output: string): string[] {
  const ipList = /Banned IP list:(.*)$/m.exec(output);
  if (!ipList) {
    throw new Error(
      `No "Banned IP list" in the output of fail2ban-client: ${output}`,
    );
  }
  return ipList[1].split(/\s+/).filter((ip) => ip !== '');
}

/** A time that fail2ban printed: the local time of the server, on which the backend runs too */
function parseLocalTime(text: string): Date {
  const [year, month, day, hours, minutes, seconds] = text
    .split(/[- :]/)
    .map(Number);
  return new Date(year, month - 1, day, hours, minutes, seconds);
}

/**
 * The bans in the output of `fail2ban-client get <jail> banip --with-time`, one per line:
 * `<ip> \t<start> + <ban seconds> = <end>`, where -1 ban seconds is a permanent ban.
 */
export function parseBans(output: string): Fail2banBan[] {
  return output
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const ban =
        /^(\S+)\s+(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d) \+ (-?\d+) = /.exec(line);
      if (!ban) {
        throw new Error(
          `Unexpected ban in the output of fail2ban-client: ${line}`,
        );
      }
      const bannedSince = parseLocalTime(ban[2]);
      const banSeconds = Number(ban[3]);
      return {
        ip: ban[1],
        bannedSince,
        bannedUntil:
          banSeconds < 0
            ? null
            : new Date(bannedSince.getTime() + banSeconds * 1000),
      };
    });
}

/** The time units of fail2ban and their seconds; a number without a unit is in seconds */
const DURATION_UNITS: [RegExp, number][] = [
  [/^(s|sec|seconds?)?$/i, 1],
  [/^(m|min|minutes?)$/i, 60],
  [/^(h|hours?)$/i, 60 * 60],
  [/^(d|days?)$/i, 24 * 60 * 60],
  [/^(w|weeks?)$/i, 7 * 24 * 60 * 60],
  [/^(mon?|months?)$/i, (365.25 * 24 * 60 * 60) / 12],
  [/^(y|years?)$/i, 365.25 * 24 * 60 * 60],
];

/**
 * A duration as written in the configuration of fail2ban, e.g. `1h`, `1d 12h` or `600`, in seconds,
 * or null for a negative duration, which means forever
 */
export function parseDuration(text: string): number | null {
  if (/^-\d+$/.test(text)) return null;
  const parts = [...text.matchAll(/(\d+)\s*([a-z]*)\s*/gi)];
  if (parts.length === 0 || parts.map((part) => part[0]).join('') !== text) {
    throw new Error(
      `Unexpected duration in the configuration of fail2ban: ${text}`,
    );
  }
  return parts.reduce((seconds, [, amount, unitName]) => {
    const unit = DURATION_UNITS.find(([pattern]) => pattern.test(unitName));
    if (!unit) {
      throw new Error(
        `Unexpected duration in the configuration of fail2ban: ${text}`,
      );
    }
    return seconds + Number(amount) * unit[1];
  }, 0);
}

/**
 * The configuration of each jail in the output of `fail2ban-client -d`, which prints one Python list per line, e.g.
 * `['set', 'sshd', 'maxretry', 5]`, `['set', 'sshd', 'bantime', '1h']` or `['set', 'sshd', 'addignoreip', '::1']`
 */
export function parseJailConfigs(
  output: string,
): Map<string, Fail2banJailConfig> {
  const optionsByJail = new Map<string, Record<string, string[] | undefined>>();
  for (const [, jail, option, values] of output.matchAll(
    /^\['set', '([^']+)', '(maxretry|findtime|bantime|bantime\.increment|bantime\.maxtime|addignoreip)'(.*)\]$/gm,
  )) {
    const options = optionsByJail.get(jail) ?? {};
    // strings are quoted, numbers and booleans are not
    options[option] = [
      ...values.matchAll(/, (?:'(?<text>[^']*)'|(?<literal>[^',]+))/g),
    ].map(({ groups }) => groups?.['text'] ?? groups?.['literal'] ?? '');
    optionsByJail.set(jail, options);
  }

  const configs = new Map<string, Fail2banJailConfig>();
  for (const [jail, options] of optionsByJail) {
    const getValue = (option: string): string => {
      const value = options[option]?.[0];
      if (value === undefined) {
        throw new Error(
          `No "${option}" of the jail ${jail} in the output of fail2ban-client -d`,
        );
      }
      return value;
    };
    const findTime = parseDuration(getValue('findtime'));
    if (findTime === null) {
      throw new Error(`Negative "findtime" of the jail ${jail}`);
    }
    // empty or missing if it is not configured
    const maxBanTime = options['bantime.maxtime']?.[0];
    configs.set(jail, {
      maxRetry: Number(getValue('maxretry')),
      findTime,
      banTime: parseDuration(getValue('bantime')),
      banTimeIncrement: options['bantime.increment']?.[0] === 'True',
      maxBanTime: maxBanTime ? parseDuration(maxBanTime) : null,
      ignoredIps: options['addignoreip'] ?? [],
    });
  }
  return configs;
}

/**
 * Reads the configuration files of fail2ban, which include the settings that only exist on the production machine.
 * The running fail2ban would need a call of the client for each setting of each jail, which is slow on the
 * Raspberry Pi, and differs from the files only if they were changed without a reload.
 * The status is useful without the configuration too, so it does not fail if the configuration cannot be read.
 */
async function getJailConfigs(
  client: Fail2banClient,
): Promise<Map<string, Fail2banJailConfig>> {
  try {
    return parseJailConfigs(await client(['-d']));
  } catch (error) {
    logger.warn(
      `The configuration of fail2ban could not be read: ${getClientErrorDetail(error as ExecFileException)}`,
    );
    return new Map();
  }
}

/**
 * The bans with their times, which need another call of the client.
 * It starts slowly on the Raspberry Pi, so it runs only if they are shown.
 */
async function getDetailedBans(
  name: string,
  bannedIps: string[],
  client: Fail2banClient,
): Promise<Fail2banBan[] | null> {
  if (bannedIps.length === 0) return [];
  if (bannedIps.length > MAX_DETAILED_BANS) return null;
  return parseBans(await client(['get', name, 'banip', '--with-time']));
}

async function getJail(
  name: string,
  client: Fail2banClient,
): Promise<Omit<Fail2banJail, 'config'>> {
  const status = await client(['status', name]);
  const bannedIps = parseBannedIps(status);
  return {
    name,
    currentlyFailed: parseCounter(status, 'Currently failed'),
    totalFailed: parseCounter(status, 'Total failed'),
    totalBanned: parseCounter(status, 'Total banned'),
    bannedIps,
    bans: await getDetailedBans(name, bannedIps, client),
  };
}

/** The jails of fail2ban in the order of `JAIL_ORDER`, their bans and configuration, or why there are none */
export async function getFail2banStatus(
  client: Fail2banClient = runFail2banClient,
): Promise<Fail2banStatus> {
  let overview: string;
  try {
    overview = await client(['status']);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return { state: 'not_installed' };
    }
    return {
      state: 'not_running',
      detail: getClientErrorDetail(error as ExecFileException),
    };
  }
  const names = parseJailNames(overview).sort(
    (a, b) => getJailRank(a) - getJailRank(b),
  );
  const [configs, jails] = await Promise.all([
    getJailConfigs(client),
    Promise.all(names.map((name) => getJail(name, client))),
  ]);
  return {
    state: 'running',
    jails: jails.map((jail) => ({
      ...jail,
      config: configs.get(jail.name) ?? null,
    })),
  };
}

@Injectable()
export class Fail2banService {
  getStatus(): Promise<Fail2banStatus> {
    return getFail2banStatus();
  }
}

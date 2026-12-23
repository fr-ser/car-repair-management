import { Injectable } from '@nestjs/common';
import { ExecFileException, execFile } from 'node:child_process';
import { constants } from 'node:fs';
import { access } from 'node:fs/promises';
import { delimiter, join } from 'node:path';

const FAIL2BAN_CLIENT = 'fail2ban-client';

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
 */
export const runFail2banClient: Fail2banClient = async (args) => {
  if (process.getuid?.() === 0) return execFileText(FAIL2BAN_CLIENT, args);
  // sudo would only print that it found no such command: report it like running it directly would
  if (!(await isOnPath(FAIL2BAN_CLIENT))) {
    throw Object.assign(new Error(`${FAIL2BAN_CLIENT} is not on the PATH`), {
      code: 'ENOENT',
    });
  }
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
): Promise<Fail2banJail> {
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

/** The jails of fail2ban in the order of `JAIL_ORDER` and their bans, or why there are none */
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
  const jails = await Promise.all(names.map((name) => getJail(name, client)));
  return { state: 'running', jails };
}

@Injectable()
export class Fail2banService {
  getStatus(): Promise<Fail2banStatus> {
    return getFail2banStatus();
  }
}

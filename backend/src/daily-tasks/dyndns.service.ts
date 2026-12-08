import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { resolve4 } from 'node:dns/promises';

const REQUEST_TIMEOUT_MS = 30_000;
export const PUBLIC_IP_URL = 'https://api.ipify.org';
export const DNSEXIT_UPDATE_URL = 'https://api.dnsexit.com/dns/ud/';
// DNSExit answers with JSON like {"code": 0, "message": "Success"}; code 1 means the IP was already up to date,
// every other code is an error (https://dnsexit.com/dns/dns-api/)
const DNSEXIT_SUCCESS_CODES = [0, 1];

/**
 * Keeps the DNSExit dynamic DNS entry DYNDNS_HOST pointed at the router's public IP address.
 * Every 12 minutes (and at startup) it looks up the public IPv4 address and only sends an update
 * to DNSExit when it differs from the last one, the way
 * `curl https://api.dnsexit.com/dns/ud/?apikey=<key> -d host=<host> -d ip=<ip>` does.
 * The IP address is sent explicitly, because DNSExit would otherwise take the address of the request,
 * which could be an IPv6 address. DNSExit asks for more than 4 minutes between updates.
 * The API key is a secret, so it is never logged.
 */
@Injectable()
export class DynDnsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DynDnsService.name);
  // the IP address the host points to; read from DNS on the first run, so a restart sends no update
  private knownIp: string | undefined;
  // failures are logged once until the next success, so they do not fill the log every 12 minutes
  private lastRunFailed = false;

  constructor(private configService: ConfigService) {}

  onApplicationBootstrap() {
    void this.runScheduled();
  }

  @Cron('*/12 * * * *')
  async runScheduled(): Promise<void> {
    try {
      await this.run();
    } catch {
      // already logged in run()
    }
  }

  /** Throws if the update failed, so the manual trigger reports it */
  async run(): Promise<void> {
    const apiKey = this.configService.get<string>('DYNDNS_API_KEY');
    const host = this.configService.get<string>('DYNDNS_HOST');
    if (!apiKey || !host) return;

    try {
      const publicIp = await this.fetchPublicIp();
      this.knownIp ??= await this.resolveHost(host);
      if (publicIp !== this.knownIp) {
        await this.sendUpdate(apiKey, host, publicIp);
        this.logger.log(
          `Dynamic DNS: ${host} updated from ${this.knownIp ?? 'none'} to ${publicIp}`,
        );
        this.knownIp = publicIp;
      } else if (this.lastRunFailed) {
        this.logger.log(`Dynamic DNS: ${host} is up to date (${publicIp})`);
      }
      this.lastRunFailed = false;
    } catch (error) {
      // a fetch error names the cause (e.g. a timeout or DNS failure), never the URL with the key
      const reason =
        error instanceof Error
          ? [error.message, (error.cause as Error | undefined)?.message]
              .filter(Boolean)
              .join(': ')
          : String(error);
      if (!this.lastRunFailed) {
        this.logger.error(`Dynamic DNS update failed: ${reason}`);
      }
      this.lastRunFailed = true;
      throw new Error(`Dynamic DNS update failed: ${reason}`, { cause: error });
    }
  }

  private async fetchPublicIp(): Promise<string> {
    const response = await fetch(PUBLIC_IP_URL, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const ip = (await response.text()).trim();
    if (!response.ok || !/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
      throw new Error(
        `public IP lookup: status ${response.status}, answer "${ip.slice(0, 100)}"`,
      );
    }
    return ip;
  }

  /** The IP address the host currently points to, or undefined if it has none (yet) */
  private async resolveHost(host: string): Promise<string | undefined> {
    try {
      return (await resolve4(host))[0];
    } catch {
      return undefined;
    }
  }

  private async sendUpdate(
    apiKey: string,
    host: string,
    ip: string,
  ): Promise<void> {
    const url = `${DNSEXIT_UPDATE_URL}?${new URLSearchParams({ apikey: apiKey })}`;
    const response = await fetch(url, {
      method: 'POST',
      body: new URLSearchParams({ host, ip }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const answer = (await response.text()).trim().slice(0, 300);
    let code: unknown;
    try {
      code = (JSON.parse(answer) as { code?: unknown }).code;
    } catch {
      // not JSON: only the status decides
    }
    if (
      !response.ok ||
      (typeof code === 'number' && !DNSEXIT_SUCCESS_CODES.includes(code))
    ) {
      throw new Error(
        `DNSExit: status ${response.status}, answer "${answer.replaceAll(apiKey, '***')}"`,
      );
    }
  }
}

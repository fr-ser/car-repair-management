import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';

const REQUEST_TIMEOUT_MS = 30_000;

// Answers of the common dyndns2 protocol (and DuckDNS' "KO") that report an error with status 200
const ERROR_ANSWERS = [
  'badauth',
  'notfqdn',
  'nohost',
  'numhost',
  'abuse',
  'badagent',
  'dnserr',
  '911',
  'ko',
];

/**
 * Keeps a dynamic DNS entry pointed at the router's public IP address.
 * It calls DYNDNS_UPDATE_URL, the update URL of the DNS provider including its token
 * (e.g. `https://www.duckdns.org/update?domains=<name>&token=<token>`), at startup and every 10 minutes.
 * The provider takes the IP address from the request itself, so the URL needs none.
 * The URL holds a secret, so it is never logged.
 */
@Injectable()
export class DynDnsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DynDnsService.name);
  // only changes are logged, so a working update does not fill the log every 10 minutes
  private lastUpdateSucceeded: boolean | undefined;

  constructor(private configService: ConfigService) {}

  onApplicationBootstrap() {
    void this.runScheduled();
  }

  @Cron('*/10 * * * *')
  async runScheduled(): Promise<void> {
    try {
      await this.run();
    } catch {
      // already logged in run()
    }
  }

  /** Throws if the update failed, so the manual trigger reports it */
  async run(): Promise<void> {
    const url = this.configService.get<string>('DYNDNS_UPDATE_URL');
    if (!url) return;

    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      const answer = (await response.text()).trim().slice(0, 200);
      const firstWord = answer.split(/\s/)[0]?.toLowerCase() ?? '';
      if (!response.ok || ERROR_ANSWERS.includes(firstWord)) {
        throw new Error(`status ${response.status}, answer "${answer}"`);
      }
      if (this.lastUpdateSucceeded !== true) {
        this.logger.log(`Dynamic DNS update succeeded: "${answer}"`);
      }
      this.lastUpdateSucceeded = true;
    } catch (error) {
      // a fetch error names the cause (e.g. a timeout or DNS failure), never the URL
      const reason =
        error instanceof Error
          ? [error.message, (error.cause as Error | undefined)?.message]
              .filter(Boolean)
              .join(': ')
          : String(error);
      if (this.lastUpdateSucceeded !== false) {
        this.logger.error(`Dynamic DNS update failed: ${reason}`);
      }
      this.lastUpdateSucceeded = false;
      throw new Error(`Dynamic DNS update failed: ${reason}`, { cause: error });
    }
  }
}

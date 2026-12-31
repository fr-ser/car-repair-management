import { Transform, plainToInstance } from 'class-transformer';
import {
  IsFQDN,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Min,
  ValidateIf,
  validateSync,
} from 'class-validator';

export const ENV_FILE_PATH = process.env.CONFIG_PATH || '.env';
export const GLOBAL_API_PREFIX = 'api';
export const AUTH_JWT_COOKIE_KEY = 'car_app_jwt';
export const JWT_LIFETIME = '12h';
export const JWT_RENEW_THRESHOLD_S = 60 * 60 * 6; // 6 hours in seconds

/** A boolean variable: the implicit conversion would turn 'false' into true. */
function IsTrueString() {
  return Transform(
    ({ obj, key }: { obj: Record<string, unknown>; key: string }) =>
      String(obj[key]) === 'true',
  );
}

class EnvironmentVariables {
  @IsNumber()
  @Min(1000)
  declare PORT: number;

  @IsNotEmpty()
  @IsString()
  declare DATABASE_URL: string;

  // Mail and Dropbox are needed by the daily tasks (reminders and backups)
  @IsNotEmpty() @IsString() declare APP_MAIL_HOST: string;
  @IsInt() @Min(1) declare APP_MAIL_PORT: number;
  @IsNotEmpty() @IsString() declare APP_MAIL_USER: string;
  @IsNotEmpty() @IsString() declare APP_MAIL_PASSWORD: string;
  @IsNotEmpty() @IsString() declare APP_MAIL_FROM: string;
  // Optional so the app still starts without them; that email is then skipped and an error logged
  @IsOptional()
  @IsNotEmpty()
  @IsString()
  declare APP_MAIL_NOTIFICATION_TO?: string;
  @IsOptional() @IsNotEmpty() @IsString() declare APP_MAIL_ADMIN_TO?: string;

  @IsNotEmpty() @IsString() declare DROPBOX_CLIENT_ID: string;
  @IsNotEmpty() @IsString() declare DROPBOX_CLIENT_SECRET: string;
  @IsNotEmpty() @IsString() declare DROPBOX_REFRESH_TOKEN: string;
  @IsOptional() @IsString() declare DROPBOX_PATH_PREFIX?: string;

  @IsNotEmpty()
  @IsString()
  declare STATIC_FILE_ROOT: string;

  @IsNotEmpty()
  @IsString()
  declare JWT_SECRET: string;

  @IsNotEmpty()
  @IsString()
  declare USERNAME: string;

  @IsNotEmpty()
  @IsString()
  declare PASSWORD: string;

  @IsNotEmpty()
  @IsString()
  declare LOG_FILE_PATH: string;

  // Optional login for maintaining the app, with the debug endpoints (see ADMINISTRATION_ROLE)
  @IsOptional()
  @IsNotEmpty()
  @IsString()
  declare ADMINISTRATION_USERNAME?: string;

  @IsOptional()
  @IsNotEmpty()
  @IsString()
  declare ADMINISTRATION_PASSWORD?: string;

  // Optional diagnostics user, which may only read data (see DIAGNOSTICS_ROLE)
  @IsOptional()
  @IsNotEmpty()
  @IsString()
  declare DIAGNOSTICS_USERNAME?: string;

  @IsOptional()
  @IsNotEmpty()
  @IsString()
  declare DIAGNOSTICS_PASSWORD?: string;

  @IsTrueString()
  BLOCK_NON_BROWSERS = false;

  // HTTPS next to the plain HTTP port (see deployment-car-repair/README.md)
  @IsTrueString()
  USE_HTTPS = false;

  @ValidateIf((env: EnvironmentVariables) => env.USE_HTTPS)
  @IsInt()
  @Min(1000)
  declare HTTPS_PORT: number;

  // The port browsers reach HTTPS on, which the router forwards to HTTPS_PORT (default 443)
  @IsInt()
  @Min(1)
  // the type annotation is needed to convert the string of the environment
  HTTPS_PUBLIC_PORT: number = 443;

  @ValidateIf((env: EnvironmentVariables) => env.USE_HTTPS)
  @IsNotEmpty()
  @IsString()
  declare HTTPS_KEY_PATH: string;

  @ValidateIf((env: EnvironmentVariables) => env.USE_HTTPS)
  @IsNotEmpty()
  @IsString()
  declare HTTPS_CERT_PATH: string;

  // Address of the app by domain (e.g. http://example.com, which is redirected to HTTPS if that is on);
  // users who open it by IP address see a hint to it, and their login page forwards to it if it works over HTTPS
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  declare PUBLIC_URL?: string;

  // Address AI assistants reach the app at (e.g. https://example.com); without it, MCP and its OAuth login are off.
  // Checked in validate(), because it must be an origin and may only be plain HTTP on localhost
  @IsOptional() @IsNotEmpty() @IsString() declare MCP_PUBLIC_URL?: string;
  // Hosts of the assistants that may be connected, comma-separated; programs on the user's own computer always may
  @IsNotEmpty()
  @IsString()
  MCP_REDIRECT_HOSTS = 'claude.ai,claude.com,chatgpt.com';

  // DNSExit dynamic DNS entry, kept pointed at the public IP address (see DynDnsService)
  @IsOptional() @IsNotEmpty() @IsString() declare DYNDNS_API_KEY?: string;
  @IsOptional() @IsFQDN() declare DYNDNS_HOST?: string;

  @IsTrueString()
  DISABLE_REQUEST_LOGGING = false;

  @IsTrueString()
  LOG_ASSET_REQUESTS = false;

  // Document company info
  @IsNotEmpty() @IsString() declare DOC_COMPANY_TITLE: string;
  @IsNotEmpty() @IsString() declare DOC_COMPANY_SUB_TITLE: string;
  @IsNotEmpty() @IsString() declare DOC_STREET_AND_NUMBER: string;
  @IsNotEmpty() @IsString() declare DOC_POSTAL_CODE: string;
  @IsNotEmpty() @IsString() declare DOC_CITY: string;
  @IsNotEmpty() @IsString() declare DOC_ZIP_AND_CITY: string;
  @IsNotEmpty() @IsString() declare DOC_PHONE_NUMBER: string;
  @IsNotEmpty() @IsString() declare DOC_EMAIL: string;
  @IsNotEmpty() @IsString() declare DOC_OWNER: string;
  @IsNotEmpty() @IsString() declare DOC_BANK: string;
  @IsNotEmpty() @IsString() declare DOC_BIC: string;
  @IsNotEmpty() @IsString() declare DOC_IBAN: string;
  @IsNotEmpty() @IsString() declare DOC_VAT_ID: string;
  @IsNotEmpty() @IsString() declare DOC_TAX_ID: string;
}

const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/** Whether the URL leads to the computer it is opened on, where plain HTTP is safe */
export function isLoopbackUrl(url: URL): boolean {
  return url.protocol === 'http:' && LOOPBACK_HOSTS.includes(url.hostname);
}

/** An address without a path that never sends the tokens of the assistants unencrypted over the internet */
function isSecureOrigin(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  const isOrigin = value === url.origin || value === `${url.origin}/`;
  return isOrigin && (url.protocol === 'https:' || isLoopbackUrl(url));
}

export function validate(config: Record<string, unknown>) {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
    exposeDefaultValues: true,
  });
  const errors = validateSync(validatedConfig);

  if (errors.length > 0) {
    throw new Error(errors.toString());
  }
  if (
    !validatedConfig.ADMINISTRATION_USERNAME !==
    !validatedConfig.ADMINISTRATION_PASSWORD
  ) {
    throw new Error(
      'ADMINISTRATION_USERNAME and ADMINISTRATION_PASSWORD must be set together',
    );
  }
  if (
    !validatedConfig.DIAGNOSTICS_USERNAME !==
    !validatedConfig.DIAGNOSTICS_PASSWORD
  ) {
    throw new Error(
      'DIAGNOSTICS_USERNAME and DIAGNOSTICS_PASSWORD must be set together',
    );
  }
  if (!validatedConfig.DYNDNS_API_KEY !== !validatedConfig.DYNDNS_HOST) {
    throw new Error('DYNDNS_API_KEY and DYNDNS_HOST must be set together');
  }
  if (
    validatedConfig.MCP_PUBLIC_URL !== undefined &&
    !isSecureOrigin(validatedConfig.MCP_PUBLIC_URL)
  ) {
    throw new Error(
      'MCP_PUBLIC_URL must be an https address without a path (http only for localhost)',
    );
  }
  // the sign-in finds the role by the username
  const userNames = [
    validatedConfig.USERNAME,
    validatedConfig.ADMINISTRATION_USERNAME,
    validatedConfig.DIAGNOSTICS_USERNAME,
  ].filter((userName) => userName !== undefined);
  if (new Set(userNames).size !== userNames.length) {
    throw new Error(
      'USERNAME, ADMINISTRATION_USERNAME and DIAGNOSTICS_USERNAME must differ',
    );
  }
  return validatedConfig;
}

export type AppConfig = EnvironmentVariables;

let appConfig: AppConfig | undefined;

/** The configuration for code without access to Nest's `ConfigService`; Nest loads the `.env` file first. */
export function getConfig(): AppConfig {
  appConfig ??= validate(process.env);
  return appConfig;
}

import { plainToInstance } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  validateSync,
} from 'class-validator';

export const ENV_FILE_PATH = process.env.CONFIG_PATH || '.env';
export const GLOBAL_API_PREFIX = 'api';
export const AUTH_JWT_COOKIE_KEY = 'car_app_jwt';
export const JWT_LIFETIME = '12h';
export const JWT_RENEW_THRESHOLD_S = 60 * 60 * 6; // 6 hours in seconds

class EnvironmentVariables {
  @IsNumber()
  @Min(1000)
  declare PORT: number;

  @IsNotEmpty()
  @IsString()
  declare DATABASE_URL: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  declare LOGIN_THROTTLE_LIMIT_PER_MINUTE?: number;

  // Mail and Dropbox are needed by the daily tasks (reminders and backups)
  @IsNotEmpty() @IsString() declare APP_MAIL_HOST: string;
  @IsInt() @Min(1) declare APP_MAIL_PORT: number;
  @IsNotEmpty() @IsString() declare APP_MAIL_USER: string;
  @IsNotEmpty() @IsString() declare APP_MAIL_PASSWORD: string;
  @IsNotEmpty() @IsString() declare APP_MAIL_FROM: string;
  // Optional so the app still starts without them; sending that email then fails and is logged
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

  // Optional second login that may only read data (see READ_ONLY_ROLE)
  @IsOptional()
  @IsNotEmpty()
  @IsString()
  declare READONLY_USERNAME?: string;

  @IsOptional()
  @IsNotEmpty()
  @IsString()
  declare READONLY_PASSWORD?: string;

  @IsOptional()
  @IsBoolean()
  declare BLOCK_NON_BROWSERS: boolean;

  @IsOptional()
  @IsBoolean()
  declare DISABLE_REQUEST_LOGGING: boolean;

  @IsOptional()
  @IsBoolean()
  declare LOG_ASSET_REQUESTS: boolean;

  // Document company info
  @IsNotEmpty() @IsString() declare DOC_COMPANY_TITLE: string;
  @IsNotEmpty() @IsString() declare DOC_COMPANY_SUB_TITLE: string;
  @IsNotEmpty() @IsString() declare DOC_STREET_AND_NUMBER: string;
  @IsNotEmpty() @IsString() declare DOC_POSTAL_CODE?: string;
  @IsNotEmpty() @IsString() declare DOC_CITY?: string;
  @IsNotEmpty() @IsString() declare DOC_ZIP_AND_CITY?: string;
  @IsNotEmpty() @IsString() declare DOC_PHONE_NUMBER: string;
  @IsNotEmpty() @IsString() declare DOC_EMAIL: string;
  @IsNotEmpty() @IsString() declare DOC_OWNER: string;
  @IsNotEmpty() @IsString() declare DOC_BANK: string;
  @IsNotEmpty() @IsString() declare DOC_BIC: string;
  @IsNotEmpty() @IsString() declare DOC_IBAN: string;
  @IsNotEmpty() @IsString() declare DOC_VAT_ID: string;
  @IsNotEmpty() @IsString() declare DOC_TAX_ID: string;
}

let _config: AppConfig | undefined;

export type AppConfig = {
  PORT: number;
  STATIC_FILE_ROOT: string;
  JWT_SECRET: string;
  USERNAME: string;
  PASSWORD: string;
  LOG_FILE_PATH: string;
  READONLY_USERNAME: string | undefined;
  READONLY_PASSWORD: string | undefined;
  BLOCK_NON_BROWSERS: boolean;
  DISABLE_REQUEST_LOGGING: boolean;
  LOG_ASSET_REQUESTS: boolean;
  DOC_COMPANY_TITLE: string;
  DOC_COMPANY_SUB_TITLE: string;
  DOC_STREET_AND_NUMBER: string;
  DOC_POSTAL_CODE: string;
  DOC_CITY: string;
  DOC_ZIP_AND_CITY: string;
  DOC_PHONE_NUMBER: string;
  DOC_EMAIL: string;
  DOC_OWNER: string;
  DOC_BANK: string;
  DOC_BIC: string;
  DOC_IBAN: string;
  DOC_VAT_ID: string;
  DOC_TAX_ID: string;
};

export function getConfig(): AppConfig {
  if (!_config) {
    _config = {
      PORT: Number(process.env.PORT),
      STATIC_FILE_ROOT: process.env.STATIC_FILE_ROOT!,
      JWT_SECRET: process.env.JWT_SECRET!,
      USERNAME: process.env.USERNAME!,
      PASSWORD: process.env.PASSWORD!,
      LOG_FILE_PATH: process.env.LOG_FILE_PATH!,
      READONLY_USERNAME: process.env.READONLY_USERNAME || undefined,
      READONLY_PASSWORD: process.env.READONLY_PASSWORD || undefined,
      BLOCK_NON_BROWSERS: process.env.BLOCK_NON_BROWSERS === 'true',
      DISABLE_REQUEST_LOGGING: process.env.DISABLE_REQUEST_LOGGING === 'true',
      LOG_ASSET_REQUESTS: process.env.LOG_ASSET_REQUESTS === 'true',
      DOC_COMPANY_TITLE: process.env.DOC_COMPANY_TITLE!,
      DOC_COMPANY_SUB_TITLE: process.env.DOC_COMPANY_SUB_TITLE!,
      DOC_STREET_AND_NUMBER: process.env.DOC_STREET_AND_NUMBER!,
      DOC_POSTAL_CODE: process.env.DOC_POSTAL_CODE!,
      DOC_CITY: process.env.DOC_CITY!,
      DOC_ZIP_AND_CITY: process.env.DOC_ZIP_AND_CITY!,
      DOC_PHONE_NUMBER: process.env.DOC_PHONE_NUMBER!,
      DOC_EMAIL: process.env.DOC_EMAIL!,
      DOC_OWNER: process.env.DOC_OWNER!,
      DOC_BANK: process.env.DOC_BANK!,
      DOC_BIC: process.env.DOC_BIC!,
      DOC_IBAN: process.env.DOC_IBAN!,
      DOC_VAT_ID: process.env.DOC_VAT_ID!,
      DOC_TAX_ID: process.env.DOC_TAX_ID!,
    };
  }
  return _config;
}

export function validate(config: Record<string, unknown>) {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validatedConfig);

  if (errors.length > 0) {
    throw new Error(errors.toString());
  }
  if (
    !validatedConfig.READONLY_USERNAME !== !validatedConfig.READONLY_PASSWORD
  ) {
    throw new Error(
      'READONLY_USERNAME and READONLY_PASSWORD must be set together',
    );
  }
  if (validatedConfig.READONLY_USERNAME === validatedConfig.USERNAME) {
    throw new Error('READONLY_USERNAME must differ from USERNAME');
  }
  return validatedConfig;
}

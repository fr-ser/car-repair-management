import dotenv from 'dotenv';

export const ENV_FILE_PATH = process.env.CONFIG_PATH || './backend/.env.test';

dotenv.config({ path: ENV_FILE_PATH, quiet: true });

export const USER_NAME = process.env.USERNAME as string;
export const PASS_WORD = process.env.PASSWORD as string;
export const ADMINISTRATION_USER_NAME = process.env
  .ADMINISTRATION_USERNAME as string;
export const ADMINISTRATION_PASS_WORD = process.env
  .ADMINISTRATION_PASSWORD as string;

/** Login cookie saved by auth.setup.ts and loaded by every other test */
export const STORAGE_STATE = 'playwright/.auth/user.json';

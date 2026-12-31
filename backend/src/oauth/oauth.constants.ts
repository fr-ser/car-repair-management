import { GLOBAL_API_PREFIX } from '@/src/config';

export const MCP_PATH = 'mcp';
export const MCP_URL_PATH = `/${GLOBAL_API_PREFIX}/${MCP_PATH}`;
export const DOCUMENT_PDF_PATH = `${MCP_PATH}/document-pdf`;

/** Start of the paths where OAuth clients look for the metadata (RFC 8414 and RFC 9728) */
export const OAUTH_WELL_KNOWN_PATH = '.well-known/oauth-';

export const READ_SCOPE = 'read';
/** Also change data; the user decides on the consent page whether the assistant gets it, whatever it asked for */
export const WRITE_SCOPE = 'write';
export const ALL_SCOPES = [READ_SCOPE, WRITE_SCOPE];

export const ACCESS_TOKEN_LIFETIME_S = 60 * 60;
/** Short, as whoever has the link gets the file, and long enough for the user to open it later in the chat */
export const PDF_LINK_LIFETIME_S = 60 * 60;
/** An assistant that is not used for this long has to be connected again */
export const GRANT_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;
export const AUTHORIZATION_CODE_LIFETIME_MS = 60 * 1000;
/** The last use is stored at most this often, to spare the SD card of the production machine */
export const LAST_USE_INTERVAL_MS = 60 * 1000;
/** How long a replaced refresh token still works, for an assistant that did not receive the new one */
export const REFRESH_RETRY_MS = 2 * 60 * 1000;

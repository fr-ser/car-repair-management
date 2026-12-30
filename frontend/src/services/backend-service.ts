import i18n from '@/src/i18n';
import {
  CreateArticleRequest,
  UpdateArticleRequest,
} from '@/src/types/articles';
import {
  BackendArticle,
  BackendCar,
  BackendCarWithOwner,
  BackendClient,
  BackendClientWithCars,
  BackendDocument,
  BackendDocumentWithPositions,
  BackendOrderWithPositions,
  BackendOverviewOrder,
  BackendPaginatedResponse,
} from '@/src/types/backend-contracts';
import { CreateCarRequest, UpdateCarRequest } from '@/src/types/cars';
import { CreateClientRequest } from '@/src/types/clients';
import { CreateDocumentRequest, DOCUMENT_TYPE } from '@/src/types/documents';
import * as Errors from '@/src/types/errors';
import { CreateOrderRequest, UpdateOrderRequest } from '@/src/types/orders';
import { loginUrl } from '@/src/utils/loginRedirect';

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  // Error responses may have no or a non-JSON body (e.g. a proxy error page)
  const data: unknown = await response.json().catch(() => undefined);
  handleErrorResponse(response, data);
  if (response.status === 401) {
    // without an error the caller would take the response for a success, e.g. of saving
    throw new Errors.SignedOutError(i18n.t('common.signedOut'));
  }
  return data as T;
}

function paginatedUrl(
  base: string,
  page: number,
  limit: number,
  search: string,
) {
  const params = new URLSearchParams({
    page: (page + 1).toString(),
    limit: limit.toString(),
  });
  if (search) params.append('search', search);
  return `${base}?${params}`;
}

export async function signIn(userName: string, password: string) {
  const response = await fetch(`/api/auth/sign-in`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userName, password }),
  });
  if (!response.ok) {
    throw new Error('login failed');
  }
}

/** The roles of the backend (see the README): the workshop, the administration and the diagnostics login */
export type UserRole = 'user' | 'administration' | 'readonly';

export type CurrentUser = { userName: string; role: UserRole };

export function fetchCurrentUser() {
  return apiFetch<CurrentUser>('/api/auth/me');
}

/** What only the browser knows about the device, in CSS pixels, for the log of the backend */
type ClientDevice = {
  screenWidth: number;
  screenHeight: number;
  windowWidth: number;
  windowHeight: number;
  pixelRatio: number;
  touchPoints: number;
};

/** Lets the backend log the device; not through apiFetch, as a failure must neither redirect nor show an error */
export async function reportDevice() {
  const device: ClientDevice = {
    screenWidth: window.screen.width,
    screenHeight: window.screen.height,
    windowWidth: window.innerWidth,
    windowHeight: window.innerHeight,
    pixelRatio: window.devicePixelRatio,
    touchPoints: navigator.maxTouchPoints,
  };
  await fetch('/api/auth/device', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(device),
  });
}

export async function signOut() {
  await fetch(`/api/auth/sign-out`, { method: 'POST' });
  // a full page load also drops all cached data of the previous user
  window.location.href = '/login';
}

export function createClient(client: CreateClientRequest) {
  return apiFetch<BackendClient>('/api/clients', {
    method: 'POST',
    body: JSON.stringify(client),
  });
}

export function updateClient(clientId: number, client: CreateClientRequest) {
  return apiFetch<BackendClient>(`/api/clients/${clientId}`, {
    method: 'PATCH',
    body: JSON.stringify(client),
  });
}

export function deleteClient(clientId: number) {
  return apiFetch<object>(`/api/clients/${clientId}`, { method: 'DELETE' });
}

export function fetchClient(clientId: number) {
  return apiFetch<BackendClientWithCars>(`/api/clients/${clientId}`);
}

export function fetchClientDuplicates(values: {
  firstName: string;
  lastName: string;
  company: string;
}) {
  return apiFetch<BackendClient[]>(
    `/api/clients/duplicates?${new URLSearchParams(values)}`,
  );
}

export function fetchClients(page = 0, limit = 10, search = '') {
  return apiFetch<BackendPaginatedResponse<BackendClient>>(
    paginatedUrl('/api/clients', page, limit, search),
  );
}

export function createCar(car: CreateCarRequest) {
  return apiFetch<BackendCar>('/api/cars', {
    method: 'POST',
    body: JSON.stringify(car),
  });
}

export function updateCar(carId: number, car: UpdateCarRequest) {
  return apiFetch<BackendCar>(`/api/cars/${carId}`, {
    method: 'PATCH',
    body: JSON.stringify(car),
  });
}

export function fetchCars(
  page = 0,
  limit = 10,
  search = '',
  clientId?: number,
) {
  let url = paginatedUrl('/api/cars', page, limit, search);
  if (clientId != null) url += `&clientId=${clientId}`;
  return apiFetch<BackendPaginatedResponse<BackendCarWithOwner>>(url);
}

export function fetchCarDuplicates(values: {
  licensePlate: string;
  vin: string;
}) {
  return apiFetch<BackendCarWithOwner[]>(
    `/api/cars/duplicates?${new URLSearchParams(values)}`,
  );
}

export function fetchCar(carId: number) {
  return apiFetch<BackendCar>(`/api/cars/${carId}`);
}

export function deleteCar(carId: number) {
  return apiFetch<object>(`/api/cars/${carId}`, { method: 'DELETE' });
}

export function fetchArticles(page = 0, limit = 10, search = '') {
  return apiFetch<BackendPaginatedResponse<BackendArticle>>(
    paginatedUrl('/api/articles', page, limit, search),
  );
}

export function createArticle(article: CreateArticleRequest) {
  return apiFetch<BackendArticle>('/api/articles', {
    method: 'POST',
    body: JSON.stringify(article),
  });
}

export function updateArticle(
  articleId: string,
  article: UpdateArticleRequest,
) {
  return apiFetch<BackendArticle>(
    `/api/articles/${encodeURIComponent(articleId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(article),
    },
  );
}

export function deleteArticle(articleId: string) {
  return apiFetch<object>(`/api/articles/${encodeURIComponent(articleId)}`, {
    method: 'DELETE',
  });
}

export function fetchOrders(
  page = 0,
  limit = 10,
  search = '',
  clientId?: number,
  carId?: number,
) {
  let url = paginatedUrl('/api/orders', page, limit, search);
  if (clientId) url += `&clientId=${clientId}`;
  if (carId) url += `&carId=${carId}`;
  return apiFetch<BackendPaginatedResponse<BackendOrderWithPositions>>(url);
}

export function fetchNotInvoicedOrders(
  page = 0,
  limit = 10,
  search = '',
  withoutOffer = false,
) {
  let url = paginatedUrl(
    '/api/orders/overview/not-invoiced',
    page,
    limit,
    search,
  );
  if (withoutOffer) url += '&withoutOffer=true';
  return apiFetch<BackendPaginatedResponse<BackendOverviewOrder>>(url);
}

export function fetchOrder(orderId: number) {
  return apiFetch<BackendOrderWithPositions>(`/api/orders/${orderId}`);
}

export function createOrder(order: CreateOrderRequest) {
  return apiFetch<BackendOrderWithPositions>('/api/orders', {
    method: 'POST',
    body: JSON.stringify(order),
  });
}

export function updateOrder(orderId: number, order: UpdateOrderRequest) {
  return apiFetch<BackendOrderWithPositions>(`/api/orders/${orderId}`, {
    method: 'PATCH',
    body: JSON.stringify(order),
  });
}

export function deleteOrder(orderId: number) {
  return apiFetch<object>(`/api/orders/${orderId}`, { method: 'DELETE' });
}

export function fetchDocumentsByOrder(orderId: number) {
  return apiFetch<BackendDocument[]>(`/api/documents/by-order/${orderId}`);
}

export function fetchDocuments(page = 0, limit = 10, search = '') {
  return apiFetch<BackendPaginatedResponse<BackendDocument>>(
    paginatedUrl('/api/documents', page, limit, search),
  );
}

export function fetchDocument(documentId: number) {
  return apiFetch<BackendDocumentWithPositions>(`/api/documents/${documentId}`);
}

export function createDocument(data: CreateDocumentRequest) {
  return apiFetch<BackendDocument>('/api/documents', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function deleteDocument(documentId: number) {
  return apiFetch<object>(`/api/documents/${documentId}`, { method: 'DELETE' });
}

export async function downloadDocumentPdf(
  document: Pick<BackendDocument, 'id' | 'type' | 'documentNumber'>,
) {
  const filename =
    document.type === DOCUMENT_TYPE.INVOICE
      ? `${document.documentNumber ?? document.id}_ZUGFeRD.pdf`
      : `${document.documentNumber ?? document.id}.pdf`;
  await downloadPdf(`/api/documents/${document.id}/pdf`, filename);
}

export async function downloadDocumentsPdf(ids: number[]) {
  await downloadPdf('/api/documents/bulk-pdf', 'documents.pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  });
}

async function downloadPdf(url: string, filename: string, init?: RequestInit) {
  const response = await fetch(url, init);
  if (!response.ok) {
    const contentType = response.headers.get('content-type') ?? '';
    const data: unknown =
      response.status !== 401 &&
      (contentType.includes('application/json') ||
        contentType.includes('+json'))
        ? await response.json()
        : undefined;
    handleErrorResponse(response, data);
    return;
  }
  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  a.click();
  // Revoking right away can cancel the download in Firefox and Safari
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}

function handleErrorResponse(response: Response, responseData: unknown) {
  if (response.ok) return;

  if (response.status === 401) {
    window.location.href = loginUrl(window.location, document.referrer);
    return;
  }

  let errorMessage = 'Unknown error';
  if (
    typeof responseData === 'object' &&
    responseData !== null &&
    'message' in responseData
  ) {
    const message = responseData.message;
    if (typeof message === 'string' && message) {
      errorMessage = message;
    } else if (Array.isArray(message) && typeof message[0] === 'string') {
      errorMessage = message[0] || errorMessage;
    }
  }
  throw new Errors.RequestError(`Error! ${errorMessage}`, response.status);
}

/** Minimum level of the log lines; empty for all lines, including those without a level */
export type LogLevelFilter = '' | 'warn' | 'error';

export type LogFilter = {
  level: LogLevelFilter;
  grep: string;
  exclude: string;
  ignoreCase: boolean;
  context: string;
  tail: string;
  download: boolean;
};

export function logsUrl(filter: LogFilter) {
  const params = new URLSearchParams();
  if (filter.level) params.append('level', filter.level);
  if (filter.grep) params.append('grep', filter.grep);
  if (filter.exclude) params.append('exclude', filter.exclude);
  if (filter.ignoreCase) params.append('ignoreCase', 'true');
  if (filter.context) params.append('context', filter.context);
  if (filter.tail) params.append('tail', filter.tail);
  if (filter.download) params.append('download', 'true');
  const query = params.toString();
  return query ? `/api/logs?${query}` : '/api/logs';
}

export async function fetchLogs(filter: Omit<LogFilter, 'download'>) {
  const response = await fetch(logsUrl({ ...filter, download: false }));
  if (!response.ok) {
    const contentType = response.headers.get('content-type') ?? '';
    const data: unknown = contentType.includes('application/json')
      ? await response.json()
      : undefined;
    handleErrorResponse(response, data);
  }
  return response.text();
}

export type SqlQueryResult = {
  columns: string[];
  rows: unknown[][];
  truncated: boolean;
};

export function runSqlQuery(sql: string) {
  return apiFetch<SqlQueryResult>('/api/sql', {
    method: 'POST',
    body: JSON.stringify({ sql }),
  });
}

export type TableOverview = {
  /** The name of the table in the database */
  table: 'Client' | 'Car' | 'Article' | 'Order' | 'Document';
  count: number;
  /** ISO timestamp of the latest creation or edit, or null if the table is empty */
  lastUpdatedAt: string | null;
};

export function fetchDatabaseOverview() {
  return apiFetch<TableOverview[]>('/api/database-overview');
}

/** The device of the latest page load of a user (see `reportDevice`) */
export type LastPageLoad = {
  userName: string;
  /** Read from the user agent, e.g. "mobile"; null where it tells nothing */
  deviceType: string | null;
  os: string | null;
  browser: string | null;
  /** In CSS pixels, like the window size */
  screenWidth: number;
  screenHeight: number;
  windowWidth: number;
  windowHeight: number;
  pixelRatio: number;
  touchPoints: number;
  userAgent: string | null;
  /** ISO timestamp of the first page load */
  createdAt: string;
  /** ISO timestamp of the latest page load */
  updatedAt: string;
  /** The latest use of an AI assistant that the user connected, or null without a connected one */
  lastAssistantUse: {
    clientName: string;
    /** ISO timestamp, to the minute */
    lastUsedAt: string;
  } | null;
};

/** The latest page load of each user, the most recent first, with the latest use of their AI assistants */
export function fetchLastPageLoads() {
  return apiFetch<LastPageLoad[]>('/api/database-overview/last-page-loads');
}

/** A fail2ban jail, which bans IP addresses after too many failed logins of one kind (e.g. SSH), in the words of fail2ban */
export type Fail2banJail = {
  name: string;
  /** What `fail2ban-client` prints about the failed logins and bans */
  status: string;
  /** The lines of the configuration files that apply to the jail, or null if they could not be read */
  settings: string | null;
};

/** fail2ban on the production machine: not installed (e.g. in development), not running or not reachable, or its jails */
export type Fail2banStatus =
  | { state: 'not_installed' }
  | { state: 'not_running'; detail: string }
  | { state: 'running'; jails: Fail2banJail[] };

export function fetchFail2banStatus() {
  return apiFetch<Fail2banStatus>('/api/fail2ban/status');
}

export type AppInfo = {
  /** Address of the app by domain (PUBLIC_URL on the server), or null if not configured */
  publicUrl: string | null;
  /** Address that AI assistants connect to, or null if that is off */
  mcpUrl: string | null;
};

export function fetchAppInfo() {
  return apiFetch<AppInfo>('/api/app-info');
}

/** What an AI assistant asks for when it is connected (see OAuthService in the backend) */
export type AssistantAccessRequest = {
  /** As the assistant names itself, so it proves nothing */
  clientName: string;
  /** Where the access goes to */
  redirectHost: string;
  /** The login that the assistant would use */
  userName: string;
  /** Leads back to the assistant without access */
  cancelUrl: string;
  /** Whether the signed-in user may let the assistant change data */
  canAllowWrite: boolean;
};

/** `search` is the query string that the assistant opened the consent page with */
export function fetchAssistantAccessRequest(search: string) {
  return apiFetch<AssistantAccessRequest>(`/api/oauth/authorization${search}`);
}

export function allowAssistantAccess(search: string, allowWrite: boolean) {
  return apiFetch<{ redirectTo: string }>('/api/oauth/authorization', {
    method: 'POST',
    body: JSON.stringify({
      ...Object.fromEntries(new URLSearchParams(search)),
      // last, so that the address cannot decide it for the user
      allowWrite,
    }),
  });
}

/** An AI assistant that has access to the data */
export type AssistantConnection = {
  id: string;
  /** The start of the id, which the log of the backend shows */
  shortId: string;
  clientName: string;
  /** The login it was connected with */
  userName: string;
  /** Whether it may also change data */
  canWrite: boolean;
  /** ISO timestamp */
  createdAt: string;
  /** ISO timestamp, to the minute */
  lastUsedAt: string;
};

/** The assistants of all users, only for the administration */
export function fetchAssistantConnections() {
  return apiFetch<AssistantConnection[]>('/api/oauth/connections');
}

export function disconnectAssistant(id: string) {
  return apiFetch<void>(`/api/oauth/connections/${id}`, { method: 'DELETE' });
}

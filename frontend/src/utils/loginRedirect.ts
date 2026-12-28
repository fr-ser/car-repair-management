import { isIpAddress } from '@/src/utils/hosts';

const LOGIN_PATH = '/login';
const RETURN_PARAM = 'from';
const FORWARDED_PARAM = 'forwarded';

/** Whether the user came from the IP address to the encrypted domain (see useForwardToPublicUrl) */
export function isForwardedFromIpAddress(
  { protocol, hostname }: Pick<Location, 'protocol' | 'hostname'>,
  referrer: string,
): boolean {
  return (
    protocol === 'https:' &&
    referrer !== '' &&
    isIpAddress(new URL(referrer).hostname) &&
    !isIpAddress(hostname)
  );
}

/** The login page with the current page as parameter, so the user returns to it after the login */
export function loginUrl(
  {
    protocol,
    hostname,
    pathname,
    search,
    hash,
  }: Pick<Location, 'protocol' | 'hostname' | 'pathname' | 'search' | 'hash'>,
  referrer: string,
): string {
  // already on the login page: keep the page to return to
  if (pathname === LOGIN_PATH) return `${LOGIN_PATH}${search}`;

  const params = new URLSearchParams({
    [RETURN_PARAM]: `${pathname}${search}${hash}`,
  });
  if (isForwardedFromIpAddress({ protocol, hostname }, referrer)) {
    params.set(FORWARDED_PARAM, 'true');
  }
  return `${LOGIN_PATH}?${params}`;
}

/** Whether the user was forwarded from the IP address, from the query string of the login page */
export function isForwardedLogin(loginSearch: string): boolean {
  return new URLSearchParams(loginSearch).has(FORWARDED_PARAM);
}

/**
 * The page to open after the login, from the query string of the login page.
 * Anyone can craft a link to the login page, so it only returns pages of this app, else the start page.
 */
export function pageAfterLogin(loginSearch: string): string {
  const from = new URLSearchParams(loginSearch).get(RETURN_PARAM);
  // browsers read `//host` and `/\host` as another host and skip tabs and line breaks in URLs
  if (!from || !/^\/(?![/\\])[^\t\r\n]*$/.test(from)) return '/';

  const { pathname, search, hash } = new URL(from, window.location.origin);
  // `/.//host` becomes `//host` once the dots are resolved
  if (pathname.startsWith('//') || pathname === LOGIN_PATH) return '/';
  return `${pathname}${search}${hash}`;
}

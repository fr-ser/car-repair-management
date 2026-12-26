const STORAGE_KEY = 'public-url';
const TIMEOUT_MS = 3000;

/**
 * Keeps the address of the app by domain (PUBLIC_URL) for the login page of this browser.
 * The server only tells it to signed-in users, so that scanners that open the IP address do not learn the domain.
 * It is kept as HTTPS address, also if PUBLIC_URL is a plain HTTP one that the server redirects:
 * the login page only forwards for the encryption, so without HTTPS it must not find the domain reachable.
 */
export function rememberPublicUrl(publicUrl: string | null) {
  if (!publicUrl) {
    localStorage.removeItem(STORAGE_KEY);
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, publicUrl.replace(/^http:/, 'https:'));
  } catch {
    // the storage is full or blocked: the login page does not forward
  }
}

export function rememberedPublicUrl(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}

/**
 * Whether this browser can open the app at the URL: DNS, the port, the certificate and the app itself work.
 * It loads an image, because the URL is another origin: `fetch` would need CORS headers from the backend,
 * or hide the status of the response, so that an error page would count as reachable.
 */
export function isReachable(publicUrl: string): Promise<boolean> {
  return new Promise((resolve) => {
    const image = new Image();
    const timeout = setTimeout(() => resolve(false), TIMEOUT_MS);
    const finish = (reachable: boolean) => {
      clearTimeout(timeout);
      resolve(reachable);
    };
    image.onload = () => finish(true);
    image.onerror = () => finish(false);
    // the query keeps the browser from answering from its cache
    image.src = `${publicUrl}/favicon.png?${Date.now()}`;
  });
}

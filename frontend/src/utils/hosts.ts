/** Hosts in the address bar that are an IP address (IPv6 ones come in brackets, e.g. `[::1]`) */
export function isIpAddress(hostname: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname.startsWith('[');
}

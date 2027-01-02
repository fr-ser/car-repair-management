/**
 * What a login may do besides looking at the data, which every login may.
 * The logins get their permissions in AuthService, and PermissionsGuard checks them.
 */
export const PERMISSION = {
  /** Create and change clients, cars, orders and articles, and create invoices and offers */
  DATA_EDIT: 'data:edit',
  DATA_DELETE: 'data:delete',
  /** The debug page with its endpoints, and the same tools of AI assistants */
  DEBUG: 'debug',
} as const;
export type Permission = (typeof PERMISSION)[keyof typeof PERMISSION];

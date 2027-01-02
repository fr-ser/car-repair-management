import { ReactNode } from 'react';

import useCurrentUser from '@/src/hooks/useCurrentUser';
import { Permission } from '@/src/services/backend-service';

type IfPermittedProps = { permission: Permission; children: ReactNode };

/**
 * Hides its content, such as a button, from users without the permission.
 * It is shown until the user is known, as most users have the permission; the backend refuses the request anyway.
 */
export default function IfPermitted({
  permission,
  children,
}: IfPermittedProps) {
  const { data: currentUser } = useCurrentUser();
  if (currentUser && !currentUser.permissions.includes(permission)) return null;
  return children;
}

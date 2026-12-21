import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';

import { fetchCurrentUser } from '@/src/services/backend-service';

/** The query of the signed-in user, shared by everything that needs it */
export default function useCurrentUser() {
  const { pathname } = useLocation();
  // not on the login page, where the request would fail and redirect to it again;
  // after the login it is fetched anew, as the user may have changed
  return useQuery({
    queryKey: ['current-user'],
    queryFn: fetchCurrentUser,
    enabled: pathname !== '/login',
  });
}

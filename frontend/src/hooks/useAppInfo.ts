import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';

import { fetchAppInfo } from '@/src/services/backend-service';

/** The settings of the server that the pages need, which only change with its restart */
export default function useAppInfo() {
  const { pathname } = useLocation();
  // not on the login page, where the request would fail and redirect to it again
  return useQuery({
    queryKey: ['app-info'],
    queryFn: fetchAppInfo,
    staleTime: Infinity,
    enabled: pathname !== '/login',
  });
}

import Alert from '@mui/material/Alert';
import Link from '@mui/material/Link';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Trans } from 'react-i18next';
import { useLocation } from 'react-router-dom';

import { fetchAppInfo } from '@/src/services/backend-service';
import { isIpAddress } from '@/src/utils/hosts';
import { rememberPublicUrl } from '@/src/utils/publicUrl';

/**
 * Users who open the app by IP address (plain HTTP) see a hint to its domain (PUBLIC_URL), which is encrypted.
 * It is shown after the login, because the address comes from an authenticated endpoint.
 * The browser remembers the address, so that the login page forwards to it the next time (see useForwardToPublicUrl).
 */
export function PublicUrlHint() {
  const { pathname } = useLocation();

  if (pathname === '/login' || !isIpAddress(window.location.hostname)) {
    return null;
  }
  return <PublicUrlAlert />;
}

function PublicUrlAlert() {
  const { pathname, search } = useLocation();
  const [dismissed, setDismissed] = useState(false);
  const { data } = useQuery({
    queryKey: ['app-info'],
    queryFn: fetchAppInfo,
    staleTime: Infinity,
  });

  useEffect(() => {
    if (data) rememberPublicUrl(data.publicUrl);
  }, [data]);

  if (dismissed || !data?.publicUrl) return null;

  const target = `${data.publicUrl}${pathname}${search}`;
  return (
    <Alert
      severity="info"
      onClose={() => setDismissed(true)}
      sx={{ borderRadius: 0 }}
    >
      <Trans
        i18nKey="publicUrlHint.text"
        components={{
          link: (
            <Link href={target}>
              {data.publicUrl.replace(/^https?:\/\//, '')}
            </Link>
          ),
        }}
      />
    </Alert>
  );
}

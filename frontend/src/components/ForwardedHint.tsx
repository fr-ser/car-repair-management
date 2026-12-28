import Alert from '@mui/material/Alert';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';

import useCurrentUser from '@/src/hooks/useCurrentUser';
import {
  isForwardedFromIpAddress,
  isForwardedLogin,
} from '@/src/utils/loginRedirect';

/**
 * Asks users who were forwarded from the IP address to the domain to update their bookmark (see useForwardToPublicUrl).
 * It is shown after the login, as a bookmark of the login page would keep its query string.
 */
export function ForwardedHint() {
  const { t } = useTranslation();
  const { pathname, search } = useLocation();
  const { data: currentUser } = useCurrentUser();
  // read once when the app opens: the login page loses its query string after the login
  const [isShown, setIsShown] = useState(
    () =>
      isForwardedLogin(search) ||
      isForwardedFromIpAddress(window.location, document.referrer),
  );

  if (!isShown || !currentUser || pathname === '/login') return null;

  return (
    <Alert
      severity="warning"
      onClose={() => setIsShown(false)}
      sx={{ borderRadius: 0 }}
    >
      {t('forwardedHint.text', { host: window.location.hostname })}
    </Alert>
  );
}

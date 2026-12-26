import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

import { isIpAddress } from '@/src/utils/hosts';
import { pageAfterLogin } from '@/src/utils/loginRedirect';
import { isReachable, rememberedPublicUrl } from '@/src/utils/publicUrl';

/**
 * Forwards the login page from the IP address (plain HTTP) to the domain, where the login is encrypted.
 * The browser decides this and not the server, as only the browser knows whether the domain works for the user;
 * otherwise the app stays usable by IP address.
 * It opens the page to return to instead of the login page, as the user may still be signed in on the domain.
 */
export default function useForwardToPublicUrl() {
  const { search } = useLocation();

  useEffect(() => {
    const publicUrl = rememberedPublicUrl();
    if (!publicUrl || !isIpAddress(window.location.hostname)) return;

    let isCancelled = false;
    const cancel = () => {
      isCancelled = true;
    };
    // Do not take the page away from a user who already signs in.
    // Not on changes of the fields: browsers also fill in saved passwords without the user.
    window.addEventListener('keydown', cancel);
    window.addEventListener('pointerdown', cancel);

    isReachable(publicUrl).then((reachable) => {
      if (reachable && !isCancelled) {
        window.location.replace(`${publicUrl}${pageAfterLogin(search)}`);
      }
    });

    return () => {
      cancel();
      window.removeEventListener('keydown', cancel);
      window.removeEventListener('pointerdown', cancel);
    };
  }, [search]);
}

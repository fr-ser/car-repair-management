import { useEffect, useRef } from 'react';

import { reportDevice } from '@/src/services/backend-service';

import useCurrentUser from './useCurrentUser';

/**
 * Lets the backend log the device once per page load, as soon as a user is signed in.
 * Signing out loads the page anew, so the next sign-in reports the device again.
 * The diagnostics user reports nothing: the backend stores the device, which that user may not.
 */
export default function useReportDevice() {
  const { data: currentUser } = useCurrentUser();
  const reportedRef = useRef(false);

  useEffect(() => {
    if (
      !currentUser ||
      currentUser.role === 'diagnostics' ||
      reportedRef.current
    ) {
      return;
    }
    reportedRef.current = true;
    // only for the log: a failure must not bother the user with an error message
    reportDevice().catch(() => {});
  }, [currentUser]);
}

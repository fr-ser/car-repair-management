import { useEffect, useRef } from 'react';

import { CurrentUser, reportDevice } from '@/src/services/backend-service';

/**
 * Lets the backend log the device once per page load, as soon as a user is signed in.
 * Signing out loads the page anew, so the next sign-in reports the device again.
 */
export default function useReportDevice(currentUser: CurrentUser | undefined) {
  const reportedRef = useRef(false);

  useEffect(() => {
    if (!currentUser || reportedRef.current) return;
    reportedRef.current = true;
    // only for the log: a failure must not bother the user with an error message
    reportDevice().catch(() => {});
  }, [currentUser]);
}

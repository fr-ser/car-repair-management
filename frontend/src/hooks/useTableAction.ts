import { useTranslation } from 'react-i18next';

import useNotification from '@/src/hooks/notification/useNotification';
import { RequestError } from '@/src/types/errors';

type TableActionTexts = {
  /** Shown after the action */
  done: string;
  /** Shown if other records prevent the action (409), e.g. the orders of a client to delete */
  conflict?: string;
};

/** Runs an action on a table row (e.g. deleting it), shows its result and reloads the table */
export default function useTableAction(refetch: () => Promise<void>) {
  const { t } = useTranslation();
  const { showNotification } = useNotification();

  return async function runTableAction(
    action: () => Promise<unknown>,
    { done, conflict }: TableActionTexts,
  ) {
    try {
      await action();
    } catch (error) {
      const status = error instanceof RequestError ? error.status : undefined;
      let message =
        error instanceof Error ? error.message : t('common.unknownError');
      if (status === 404) message = t('common.recordNotFound');
      if (status === 409 && conflict) message = conflict;
      showNotification({ level: 'error', message });
      // the row is already gone, e.g. deleted in another tab
      if (status === 404) await refetch();
      return;
    }
    showNotification({ message: done });
    await refetch();
  };
}

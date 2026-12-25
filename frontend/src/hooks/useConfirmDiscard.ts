import React from 'react';
import { useTranslation } from 'react-i18next';

import useConfirmation from '@/src/hooks/confirmation/useConfirmation';

type ConfirmDiscardOptions = {
  /** Whether closing now would lose something the user entered */
  hasUnsavedChanges: boolean;
  onClose: () => void;
};

/**
 * Returns a function that closes a dialog, but asks first if that would lose unsaved changes.
 * The browser asks the same when the page is reloaded or left meanwhile.
 */
export default function useConfirmDiscard({
  hasUnsavedChanges,
  onClose,
}: ConfirmDiscardOptions) {
  const { t } = useTranslation();
  const { confirm } = useConfirmation();

  React.useEffect(() => {
    if (!hasUnsavedChanges) return;
    const askBeforeLeaving = (event: BeforeUnloadEvent) =>
      event.preventDefault();
    window.addEventListener('beforeunload', askBeforeLeaving);
    return () => window.removeEventListener('beforeunload', askBeforeLeaving);
  }, [hasUnsavedChanges]);

  return async () => {
    if (hasUnsavedChanges) {
      const isConfirmed = await confirm({
        title: t('common.unsavedChanges.title'),
        message: t('common.unsavedChanges.message'),
        confirmText: t('common.unsavedChanges.discard'),
        cancelText: t('common.unsavedChanges.keepEditing'),
        isCancelFocused: true,
      });
      if (!isConfirmed) return;
    }
    onClose();
  };
}

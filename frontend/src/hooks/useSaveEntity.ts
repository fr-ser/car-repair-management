import { useMutation } from '@tanstack/react-query';
import React from 'react';
import { useTranslation } from 'react-i18next';

import useNotification from '@/src/hooks/notification/useNotification';

type SaveEntityOptions<T extends { id: number }> = {
  /** The entity shown in the dialog, or undefined while a new one is entered */
  selectedId: number | undefined;
  isOpen: boolean;
  create: () => Promise<T>;
  update: (id: number) => Promise<unknown>;
  /** Called after every save, e.g. to notify the user and invalidate queries */
  onSaved: (id: number, isNew: boolean) => void;
  /** Called with a new entity after onSaved, e.g. to put it into the query cache so that it shows without loading */
  onCreated: (created: T) => void;
  /** Must select the created entity, so that saving again updates it instead of creating a duplicate */
  onSelectCreated: (id: number) => void;
};

/** Saves the entity of a dialog that stays open afterwards, and never creates a new entity twice */
export default function useSaveEntity<T extends { id: number }>({
  selectedId,
  isOpen,
  create,
  update,
  onSaved,
  onCreated,
  onSelectCreated,
}: SaveEntityOptions<T>) {
  const { t } = useTranslation();
  const { showNotification } = useNotification();

  // Repeated clicks are ignored with this ref instead of a disabled save button:
  // a disabled button loses the focus, and then the Escape key does not close the dialog.
  // After creating an entity it stays set until the router has selected the entity, a moment after the mutation is done.
  const isBusyRef = React.useRef(false);
  React.useEffect(() => {
    isBusyRef.current = false;
  }, [selectedId, isOpen]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (selectedId != undefined) {
        await update(selectedId);
        return { id: selectedId, created: undefined };
      }
      const created = await create();
      return { id: created.id, created };
    },
    onSuccess: ({ id, created }) => {
      onSaved(id, created != undefined);
      if (created == undefined) {
        isBusyRef.current = false;
        return;
      }

      onCreated(created);
      // react-query calls the callback of the latest render, so a dialog closed while saving is not opened again
      if (isOpen && selectedId == undefined) {
        onSelectCreated(id);
      }
    },
    onError: (error: unknown) => {
      isBusyRef.current = false;
      showNotification({
        level: 'error',
        message:
          error instanceof Error ? error.message : t('common.unknownError'),
      });
    },
  });

  const save = () => {
    if (isBusyRef.current) return;
    isBusyRef.current = true;
    mutation.mutate();
  };

  return { save, isSaving: mutation.isPending };
}

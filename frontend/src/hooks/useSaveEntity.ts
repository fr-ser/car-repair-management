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

  // State instead of mutation.isPending, which only changes some milliseconds after the click:
  // closing the dialog in between would ask about unsaved changes.
  const [isSaving, setIsSaving] = React.useState(false);

  // Repeated clicks are ignored with this ref instead of a disabled save button:
  // a disabled button loses the focus, and then the Escape key does not close the dialog.
  // After creating an entity it stays set until the router has selected the entity, a moment after the mutation is done.
  const isBusyRef = React.useRef(false);
  // Changes whenever the dialog is closed or shows another entity
  const visitRef = React.useRef(0);
  React.useEffect(() => {
    isBusyRef.current = false;
    visitRef.current += 1;
  }, [selectedId, isOpen]);

  const mutation = useMutation({
    mutationFn: async (visit: number) => {
      if (selectedId != undefined) {
        await update(selectedId);
        return { id: selectedId, created: undefined, visit };
      }
      const created = await create();
      return { id: created.id, created, visit };
    },
    onSuccess: ({ id, created, visit }) => {
      onSaved(id, created != undefined);
      if (created == undefined) {
        isBusyRef.current = false;
        return;
      }

      onCreated(created);
      // a dialog that was closed while saving must not open again
      if (visit === visitRef.current) {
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
    onSettled: () => setIsSaving(false),
  });

  const save = () => {
    if (isBusyRef.current) return;
    isBusyRef.current = true;
    setIsSaving(true);
    mutation.mutate(visitRef.current);
  };

  /** Must be called when the dialog is closed, because the router only updates "isOpen" a moment later */
  const leave = () => {
    visitRef.current += 1;
  };

  return { save, isSaving, leave };
}

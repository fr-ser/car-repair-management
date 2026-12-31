import React from 'react';

import useCurrentUser from '@/src/hooks/useCurrentUser';
import {
  Draft,
  DraftEntity,
  draftKey,
  loadDraft,
  removeDraft,
  saveDraft,
} from '@/src/utils/drafts';

/** How long an older draft is kept after opening a new form, so that typing right away does not overwrite it unnoticed */
const OVERWRITE_DELAY_MS = 5_000;

type NewEntityDraftOptions<T> = {
  entity: DraftEntity;
  /** Whether the dialog is open to enter a new entity; existing ones have no drafts */
  isNew: boolean;
  formData: T;
  setFormData: React.Dispatch<React.SetStateAction<T>>;
  /** Whether the user entered anything that is worth keeping */
  hasContent: boolean;
  /** What the user recognizes the entity by */
  label: string;
};

/** One visit of the form for a new entity */
type Visit<T> = {
  key: string | undefined;
  /** The form still has the content of the previous visit until it is reset */
  initialForm: T;
  /** The draft of an earlier visit, which the user can continue */
  olderDraft?: Draft<T>;
  isOlderDraftProtected: boolean;
  /** Whether the stored draft is the content of this form */
  ownsDraft: boolean;
};

/**
 * Keeps what the user enters for a new entity in the browser until it is saved,
 * and offers it when the form is opened again (see `DraftBanner`).
 * There is one draft per entity type: a newer one overwrites the older one.
 */
export default function useNewEntityDraft<T extends object>({
  entity,
  isNew,
  formData,
  setFormData,
  hasContent,
  label,
}: NewEntityDraftOptions<T>) {
  const { data: currentUser } = useCurrentUser();
  const key =
    isNew && currentUser && currentUser.role !== 'diagnostics'
      ? draftKey(entity, currentUser.userName)
      : undefined;

  const startVisit = (): Visit<T> => {
    const olderDraft = key ? loadDraft<T>(key) : undefined;
    return {
      key,
      initialForm: formData,
      olderDraft,
      isOlderDraftProtected: olderDraft != undefined,
      ownsDraft: false,
    };
  };
  const [visit, setVisit] = React.useState(startVisit);

  const { olderDraft, isOlderDraftProtected } = visit;
  const canSaveDraft =
    hasContent && !isOlderDraftProtected && formData !== visit.initialForm;

  if (visit.key !== key) {
    setVisit(startVisit());
  } else if (key && canSaveDraft && !visit.ownsDraft) {
    // the effect below overwrites the older draft
    setVisit({ ...visit, olderDraft: undefined, ownsDraft: true });
  }

  React.useEffect(() => {
    if (!olderDraft) return;
    const timer = setTimeout(
      () => setVisit((prev) => ({ ...prev, isOlderDraftProtected: false })),
      OVERWRITE_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [olderDraft]);

  // Saved on every change instead of after a pause, so nothing is lost when the browser closes; the forms are small
  React.useEffect(() => {
    if (key && canSaveDraft) saveDraft(key, label, formData);
  }, [key, canSaveDraft, label, formData]);

  const continueOlderDraft = () => {
    if (!olderDraft) return;
    // fields that the draft does not have, e.g. because they were added since, stay empty,
    // and fields that the form does not have any more are left out, because the API rejects them
    setFormData((prev) => ({
      ...prev,
      ...Object.fromEntries(
        Object.entries(olderDraft.form).filter(([field]) => field in prev),
      ),
    }));
    setVisit((prev) => ({
      ...prev,
      olderDraft: undefined,
      isOlderDraftProtected: false,
      ownsDraft: true,
    }));
  };

  const discardOlderDraft = () => {
    if (key) removeDraft(key);
    setVisit((prev) => ({
      ...prev,
      olderDraft: undefined,
      isOlderDraftProtected: false,
    }));
  };

  /** Must be called when the entity is created or its form is closed on purpose; keeps an older draft */
  const removeOwnDraft = () => {
    if (visit.key && visit.ownsDraft) removeDraft(visit.key);
  };

  return { olderDraft, continueOlderDraft, discardOlderDraft, removeOwnDraft };
}

import dayjs from 'dayjs';

import { serializeForm } from '@/src/utils/forms';

export type DraftEntity = 'order' | 'client' | 'car';

export type Draft<T> = {
  /** ISO timestamp of the last change */
  savedAt: string;
  /** What the user recognizes the entity by, e.g. the title of an order; may be empty */
  label: string;
  form: T;
};

const KEY_PREFIX = 'draft:';
const MAX_AGE_DAYS = 3;

/** Every user of the browser has their own draft of each entity */
export function draftKey(entity: DraftEntity, userName: string): string {
  return `${KEY_PREFIX}${entity}:${userName}`;
}

function parseDraft<T>(json: string | null): Draft<T> | undefined {
  if (!json) return undefined;
  let draft: Draft<T>;
  try {
    draft = JSON.parse(json, (_, value) =>
      typeof value?.$date === 'string' ? dayjs(value.$date) : value,
    );
  } catch {
    return undefined;
  }
  const isCurrent = dayjs(draft.savedAt).isAfter(
    dayjs().subtract(MAX_AGE_DAYS, 'day'),
  );
  return isCurrent ? draft : undefined;
}

export function loadDraft<T>(key: string): Draft<T> | undefined {
  return parseDraft<T>(localStorage.getItem(key));
}

export function saveDraft<T>(key: string, label: string, form: T) {
  const draft = serializeForm({
    savedAt: new Date().toISOString(),
    label,
    form,
  });
  try {
    localStorage.setItem(key, draft);
  } catch {
    // the storage is full or blocked: the form works without a draft
  }
}

export function removeDraft(key: string) {
  localStorage.removeItem(key);
}

/** Drafts can contain data of clients, so they must not stay in the browser when nobody opens the form again */
export function removeExpiredDrafts() {
  Object.keys(localStorage)
    .filter((key) => key.startsWith(KEY_PREFIX))
    .filter((key) => parseDraft(localStorage.getItem(key)) == undefined)
    .forEach(removeDraft);
}

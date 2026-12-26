import dayjs from 'dayjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { draftKey, loadDraft, removeExpiredDrafts, saveDraft } from '../drafts';

const KEY = draftKey('order', 'user');

describe('drafts', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ now: new Date('2026-03-17T10:00:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps the dates of a form, but not its validation messages', () => {
    saveDraft(KEY, 'Brakes', {
      orderDate: { value: dayjs('2026-03-17') },
      title: { value: 'Brakes', errorMessage: 'Required' },
      paymentDueDate: { value: null },
    });

    const draft = loadDraft<{ orderDate: { value: dayjs.Dayjs } }>(KEY);

    expect(draft?.label).toBe('Brakes');
    expect(draft?.savedAt).toBe('2026-03-17T10:00:00.000Z');
    expect(draft?.form.orderDate.value.format('YYYY-MM-DD')).toBe('2026-03-17');
    expect(draft?.form).toMatchObject({
      title: { value: 'Brakes' },
      paymentDueDate: { value: null },
    });
    expect(draft?.form).not.toHaveProperty('title.errorMessage');
  });

  it('ignores and removes a draft after three days, and nothing else', () => {
    localStorage.setItem('other', 'value');
    saveDraft(KEY, 'Old', {});
    vi.setSystemTime(new Date('2026-03-20T09:00:00Z'));
    const newKey = draftKey('client', 'user');
    saveDraft(newKey, 'New', {});
    expect(loadDraft(KEY)).toBeDefined();

    vi.setSystemTime(new Date('2026-03-20T11:00:00Z'));
    expect(loadDraft(KEY)).toBeUndefined();

    removeExpiredDrafts();
    expect(Object.keys(localStorage).sort()).toEqual([newKey, 'other']);
  });

  it('ignores an unreadable draft', () => {
    localStorage.setItem(KEY, '{');
    expect(loadDraft(KEY)).toBeUndefined();
  });

  it('does not fail when the browser cannot store the draft', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    expect(() => saveDraft(KEY, 'Brakes', {})).not.toThrow();
  });
});

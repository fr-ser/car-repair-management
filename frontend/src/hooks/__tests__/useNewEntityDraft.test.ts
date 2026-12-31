import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import useCurrentUser from '@/src/hooks/useCurrentUser';
import useFormState from '@/src/hooks/useFormState';
import { UserRole } from '@/src/services/backend-service';
import { draftKey, loadDraft, saveDraft } from '@/src/utils/drafts';

import useNewEntityDraft from '../useNewEntityDraft';

vi.mock('@/src/hooks/useCurrentUser', () => ({ default: vi.fn() }));

type Form = { title: { value: string }; note: { value: string } };

const KEY = draftKey('order', 'user');
const form = (title: string): Form => ({
  title: { value: title },
  note: { value: '' },
});
const storedTitle = () => loadDraft<Form>(KEY)?.form.title.value;

function signIn(role: UserRole) {
  vi.mocked(useCurrentUser).mockReturnValue({
    data: { userName: 'user', role },
  } as ReturnType<typeof useCurrentUser>);
}

function renderDraft() {
  return renderHook(
    ({ isNew }) => {
      const state = useFormState<Form>(() => form(''));
      const draft = useNewEntityDraft({
        entity: 'order',
        isNew,
        formData: state.formData,
        setFormData: state.setFormData,
        hasContent: state.hasChanges,
        label: state.formData.title.value,
      });
      return { ...state, ...draft };
    },
    { initialProps: { isNew: true } },
  );
}

describe('useNewEntityDraft', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    signIn('user');
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('stores every change, until the draft is removed', () => {
    const { result } = renderDraft();
    expect(storedTitle()).toBeUndefined();

    act(() => result.current.setFormData(form('Br')));
    act(() => result.current.setFormData(form('Brakes')));
    expect(storedTitle()).toBe('Brakes');
    // the own draft is not offered
    expect(result.current.olderDraft).toBeUndefined();

    act(() => result.current.removeOwnDraft());
    expect(storedTitle()).toBeUndefined();
  });

  it('leaves out fields of an older draft that the form does not have any more', () => {
    saveDraft(KEY, '', { ...form('Brakes'), removed: { value: 'x' } });
    const { result } = renderDraft();

    act(() => result.current.continueOlderDraft());

    expect(result.current.formData).toEqual(form('Brakes'));
  });

  it('continues an older draft and stores the further changes', () => {
    // a field that was added to the form after the draft was stored
    saveDraft(KEY, 'Brakes', { title: { value: 'Brakes' } });
    const { result } = renderDraft();
    expect(result.current.olderDraft?.label).toBe('Brakes');

    act(() => result.current.continueOlderDraft());
    expect(result.current.formData).toEqual(form('Brakes'));
    expect(result.current.hasChanges).toBe(true);
    expect(result.current.olderDraft).toBeUndefined();

    act(() => result.current.setFormData(form('Brakes front')));
    expect(storedTitle()).toBe('Brakes front');

    act(() => result.current.removeOwnDraft());
    expect(storedTitle()).toBeUndefined();
  });

  it('discards an older draft', () => {
    saveDraft(KEY, 'Brakes', form('Brakes'));
    const { result } = renderDraft();

    act(() => result.current.discardOlderDraft());
    expect(result.current.olderDraft).toBeUndefined();
    expect(storedTitle()).toBeUndefined();

    act(() => result.current.setFormData(form('Tires')));
    expect(storedTitle()).toBe('Tires');
  });

  it('overwrites an older draft only five seconds after opening the form', () => {
    saveDraft(KEY, 'Brakes', form('Brakes'));
    const { result } = renderDraft();

    act(() => result.current.setFormData(form('Tires')));
    act(() => vi.advanceTimersByTime(4_900));
    expect(storedTitle()).toBe('Brakes');
    expect(result.current.olderDraft?.label).toBe('Brakes');

    // without a further change
    act(() => vi.advanceTimersByTime(200));
    expect(storedTitle()).toBe('Tires');
    expect(result.current.olderDraft).toBeUndefined();
  });

  it('keeps an older draft as long as nothing is entered', () => {
    saveDraft(KEY, 'Brakes', form('Brakes'));
    const { result } = renderDraft();

    act(() => vi.advanceTimersByTime(60_000));
    act(() => result.current.removeOwnDraft());

    expect(result.current.olderDraft?.label).toBe('Brakes');
    expect(storedTitle()).toBe('Brakes');
  });

  it('offers the draft when the form was left without closing it', () => {
    const { result, rerender } = renderDraft();
    act(() => result.current.setFormData(form('Brakes')));

    rerender({ isNew: false });
    act(() => result.current.resetForm(form('')));
    rerender({ isNew: true });

    expect(result.current.olderDraft?.label).toBe('Brakes');
    // the new form does not own the draft yet
    act(() => result.current.removeOwnDraft());
    expect(storedTitle()).toBe('Brakes');
  });

  it('does not take the changes of an existing entity for a new one', () => {
    const { result, rerender } = renderDraft();
    rerender({ isNew: false });
    act(() => result.current.setFormData(form('Existing order')));
    expect(storedTitle()).toBeUndefined();

    rerender({ isNew: true });
    expect(storedTitle()).toBeUndefined();
  });

  it('stores nothing for the diagnostics user', () => {
    signIn('diagnostics');
    const { result } = renderDraft();
    act(() => result.current.setFormData(form('Brakes')));
    expect(localStorage).toHaveLength(0);
  });
});

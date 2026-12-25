import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import useFormState from '../useFormState';

type Form = { name: { value: string; errorMessage?: string } };

const renderFormState = () =>
  renderHook(() => useFormState<Form>(() => ({ name: { value: 'old' } })));

describe('useFormState', () => {
  it('has changes only while a value differs from the saved one', () => {
    const { result } = renderFormState();
    expect(result.current.hasChanges).toBe(false);

    act(() => result.current.setFormData({ name: { value: 'new' } }));
    expect(result.current.hasChanges).toBe(true);

    act(() => result.current.setFormData({ name: { value: 'old' } }));
    expect(result.current.hasChanges).toBe(false);
  });

  it('does not count a validation message as a change', () => {
    const { result } = renderFormState();

    act(() =>
      result.current.setFormData({
        name: { value: 'old', errorMessage: 'Required' },
      }),
    );

    expect(result.current.hasChanges).toBe(false);
  });

  it('has no changes after saving or resetting', () => {
    const { result } = renderFormState();

    act(() => result.current.setFormData({ name: { value: 'new' } }));
    act(() => result.current.markAsSaved());
    expect(result.current.hasChanges).toBe(false);

    act(() => result.current.setFormData({ name: { value: 'newer' } }));
    act(() => result.current.resetForm({ name: { value: 'other' } }));
    expect(result.current.hasChanges).toBe(false);
    expect(result.current.formData.name.value).toBe('other');
  });

  it('does not count prefilled values as a change', () => {
    const { result } = renderFormState();

    act(() => result.current.prefillForm(() => ({ name: { value: 'only' } })));

    expect(result.current.formData.name.value).toBe('only');
    expect(result.current.hasChanges).toBe(false);
  });
});

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import useConfirmDiscard from '../useConfirmDiscard';

const confirm = vi.fn();
vi.mock('@/src/hooks/confirmation/useConfirmation', () => ({
  default: () => ({ confirm }),
}));

function leavePage() {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return { isAsked: event.defaultPrevented };
}

describe('useConfirmDiscard', () => {
  it('closes without asking if nothing would be lost', async () => {
    const onClose = vi.fn();
    const { result } = renderHook(() =>
      useConfirmDiscard({ hasUnsavedChanges: false, onClose }),
    );

    await act(() => result.current());

    expect(confirm).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    expect(leavePage().isAsked).toBe(false);
  });

  it.each([true, false])(
    'asks before losing changes (confirmed: %s)',
    async (isConfirmed) => {
      confirm.mockResolvedValue(isConfirmed);
      const onClose = vi.fn();
      const { result } = renderHook(() =>
        useConfirmDiscard({ hasUnsavedChanges: true, onClose }),
      );

      await act(() => result.current());

      expect(confirm).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(isConfirmed ? 1 : 0);
    },
  );

  it('asks before leaving the page only while there are changes', () => {
    const { rerender, unmount } = renderHook(
      ({ hasUnsavedChanges }) =>
        useConfirmDiscard({ hasUnsavedChanges, onClose: vi.fn() }),
      { initialProps: { hasUnsavedChanges: true } },
    );
    expect(leavePage().isAsked).toBe(true);

    rerender({ hasUnsavedChanges: false });
    expect(leavePage().isAsked).toBe(false);

    rerender({ hasUnsavedChanges: true });
    unmount();
    expect(leavePage().isAsked).toBe(false);
  });
});

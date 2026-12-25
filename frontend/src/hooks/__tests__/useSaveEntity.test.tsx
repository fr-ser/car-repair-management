import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import useSaveEntity from '../useSaveEntity';

const showNotification = vi.fn();
vi.mock('@/src/hooks/notification/useNotification', () => ({
  default: () => ({ showNotification }),
}));

const create = vi.fn();
const update = vi.fn();
const onSaved = vi.fn();
const onCreated = vi.fn();
const onSelectCreated = vi.fn();

function renderSaveEntity(initialProps: {
  selectedId: number | undefined;
  isOpen: boolean;
}) {
  const queryClient = new QueryClient();
  return renderHook(
    (props: typeof initialProps) =>
      useSaveEntity({
        ...props,
        create,
        update,
        onSaved,
        onCreated,
        onSelectCreated,
      }),
    {
      initialProps,
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      ),
    },
  );
}

describe('useSaveEntity', () => {
  beforeEach(() => {
    create.mockResolvedValue({ id: 7 });
    update.mockResolvedValue({});
  });

  it('creates a new entity and selects it', async () => {
    const { result } = renderSaveEntity({
      selectedId: undefined,
      isOpen: true,
    });

    act(() => result.current.save());

    await waitFor(() => expect(onSelectCreated).toHaveBeenCalledWith(7));
    expect(onSaved).toHaveBeenCalledWith(7, true);
    expect(onCreated).toHaveBeenCalledWith({ id: 7 });
  });

  it('ignores a second click while saving', async () => {
    const { result } = renderSaveEntity({
      selectedId: undefined,
      isOpen: true,
    });

    act(() => {
      result.current.save();
      result.current.save();
    });

    await waitFor(() => expect(onSelectCreated).toHaveBeenCalled());
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('does not create a second entity until the created one is selected, then updates it', async () => {
    const { result, rerender } = renderSaveEntity({
      selectedId: undefined,
      isOpen: true,
    });
    act(() => result.current.save());
    await waitFor(() => expect(onSelectCreated).toHaveBeenCalled());

    act(() => result.current.save());
    expect(create).toHaveBeenCalledTimes(1);

    rerender({ selectedId: 7, isOpen: true });
    act(() => result.current.save());

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(7, false));
    expect(update).toHaveBeenCalledWith(7);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('does not select the created entity if the dialog was closed meanwhile', async () => {
    let finishCreate!: (value: { id: number }) => void;
    create.mockReturnValue(
      new Promise((resolve) => {
        finishCreate = resolve;
      }),
    );
    const { result, rerender } = renderSaveEntity({
      selectedId: undefined,
      isOpen: true,
    });
    act(() => result.current.save());
    await waitFor(() => expect(create).toHaveBeenCalled());

    rerender({ selectedId: undefined, isOpen: false });
    await act(async () => finishCreate({ id: 7 }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(7, true));
    expect(onSelectCreated).not.toHaveBeenCalled();
  });

  it('does not select the created entity if the answer arrives before the router has closed the dialog', async () => {
    const { result } = renderSaveEntity({
      selectedId: undefined,
      isOpen: true,
    });

    act(() => {
      result.current.save();
      result.current.leave();
    });

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(7, true));
    expect(onSelectCreated).not.toHaveBeenCalled();
  });

  it('is saving right after the click', async () => {
    const { result } = renderSaveEntity({ selectedId: 7, isOpen: true });

    act(() => result.current.save());
    expect(result.current.isSaving).toBe(true);

    await waitFor(() => expect(result.current.isSaving).toBe(false));
  });

  it('shows the error and can save again after a failure', async () => {
    create.mockRejectedValueOnce(new Error('Invalid form'));
    const { result } = renderSaveEntity({
      selectedId: undefined,
      isOpen: true,
    });

    act(() => result.current.save());
    await waitFor(() =>
      expect(showNotification).toHaveBeenCalledWith({
        level: 'error',
        message: 'Invalid form',
      }),
    );
    await waitFor(() => expect(result.current.isSaving).toBe(false));

    act(() => result.current.save());
    await waitFor(() => expect(onSelectCreated).toHaveBeenCalledWith(7));
  });
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { NotificationContext } from '@/src/hooks/notification/types';

import useTableData from '../useTableData';

function setup<T>(
  fetchFn: (
    page: number,
    limit: number,
    search: string,
  ) => Promise<{ data: T[]; meta: { totalItems: number } }>,
) {
  const showNotification = vi.fn();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <NotificationContext value={{ showNotification }}>
        {children}
      </NotificationContext>
    </QueryClientProvider>
  );
  const hook = renderHook(() => useTableData('items', fetchFn), { wrapper });
  return { ...hook, showNotification };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

describe('useTableData', () => {
  it('fetches each page once', async () => {
    const fetchFn = vi.fn((page: number) =>
      Promise.resolve({ data: [`page ${page}`], meta: { totalItems: 20 } }),
    );
    const { result } = setup(fetchFn);
    await waitFor(() => expect(result.current.items).toEqual(['page 0']));

    act(() => result.current.handlers.onPageChange(null, 1));

    await waitFor(() => expect(result.current.items).toEqual(['page 1']));
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(result.current.totalItems).toBe(20);
  });

  it('never shows a late response for a page that is no longer selected', async () => {
    const slowFirstPage = deferred<{
      data: string[];
      meta: { totalItems: number };
    }>();
    const fetchFn = vi.fn((page: number) =>
      page === 0
        ? slowFirstPage.promise
        : Promise.resolve({ data: ['page 1'], meta: { totalItems: 20 } }),
    );
    const { result } = setup(fetchFn);

    act(() => result.current.handlers.onPageChange(null, 1));
    await waitFor(() => expect(result.current.items).toEqual(['page 1']));

    await act(async () =>
      slowFirstPage.resolve({ data: ['page 0'], meta: { totalItems: 20 } }),
    );
    expect(result.current.items).toEqual(['page 1']);
  });

  it('shows a notification when loading fails', async () => {
    const { showNotification } = setup(() =>
      Promise.reject(new Error('Error! Something broke')),
    );

    await waitFor(() =>
      expect(showNotification).toHaveBeenCalledWith({
        message: 'Error! Something broke',
        level: 'error',
      }),
    );
  });
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import * as React from 'react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { NotificationContext } from '@/src/hooks/notification/types';

import useTableData from '../useTableData';

function setup<T>(
  fetchFn: (
    page: number,
    limit: number,
    search: string,
  ) => Promise<{ data: T[]; meta: { totalItems: number } }>,
  queryKey: () => string | readonly unknown[] = () => 'items',
  url = '/items',
) {
  const showNotification = vi.fn();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <MemoryRouter initialEntries={[url]}>
      <QueryClientProvider client={queryClient}>
        <NotificationContext value={{ showNotification }}>
          {children}
        </NotificationContext>
      </QueryClientProvider>
    </MemoryRouter>
  );
  const hook = renderHook(
    () => ({
      ...useTableData(queryKey(), fetchFn),
      location: useLocation(),
      navigate: useNavigate(),
    }),
    { wrapper },
  );
  return { ...hook, showNotification };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

const typeSearch = (value: string) =>
  ({ target: { value } }) as React.ChangeEvent<HTMLInputElement>;

describe('useTableData', () => {
  it('starts with the page, rows and search of the URL', async () => {
    const fetchFn = vi.fn(() =>
      Promise.resolve({ data: ['row'], meta: { totalItems: 60 } }),
    );
    const { result } = setup(
      fetchFn,
      undefined,
      '/items?page=2&rows=25&search=a',
    );
    await waitFor(() => expect(result.current.items).toEqual(['row']));

    expect(fetchFn).toHaveBeenCalledExactlyOnceWith(1, 25, 'a');
    expect(result.current.searchTerm).toBe('a');
  });

  it('keeps the page and the search in the URL, next to other parameters', async () => {
    const fetchFn = vi.fn(() =>
      Promise.resolve({ data: ['row'], meta: { totalItems: 60 } }),
    );
    const { result } = setup(fetchFn, undefined, '/items?clientId=3');
    await waitFor(() => expect(result.current.items).toEqual(['row']));

    act(() => result.current.handlers.onPageChange(null, 2));
    expect(result.current.location.search).toBe('?clientId=3&page=3');

    // only the last text is applied, after a pause, and it starts with the first page
    act(() => result.current.handlers.onSearchChange(typeSearch('a')));
    act(() => result.current.handlers.onSearchChange(typeSearch('ab')));
    expect(result.current.searchTerm).toBe('ab');
    await waitFor(() =>
      expect(result.current.location.search).toBe('?clientId=3&search=ab'),
    );
    await waitFor(() => expect(fetchFn).toHaveBeenLastCalledWith(0, 10, 'ab'));
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('resets the search field when a link leads to the list without a search', async () => {
    const { result } = setup(
      () => Promise.resolve({ data: ['row'], meta: { totalItems: 60 } }),
      undefined,
      '/items?page=2&search=a',
    );
    act(() => result.current.handlers.onSearchChange(typeSearch('ab')));

    act(() => void result.current.navigate('/items'));

    expect(result.current.searchTerm).toBe('');
    expect(result.current.page).toBe(0);
    // the text typed before does not come back
    await act(() => new Promise((resolve) => setTimeout(resolve, 600)));
    expect(result.current.location.search).toBe('');
  });

  it('goes to the last page if the page does not exist any more', async () => {
    const { result } = setup(
      (page) =>
        Promise.resolve({
          data: page < 2 ? [`page ${page}`] : [],
          meta: { totalItems: 20 },
        }),
      undefined,
      '/items?page=3',
    );

    await waitFor(() => expect(result.current.items).toEqual(['page 1']));
    expect(result.current.location.search).toBe('?page=2');
  });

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

  it('keeps the previous rows while another page loads', async () => {
    const secondPage = deferred<{
      data: string[];
      meta: { totalItems: number };
    }>();
    const { result } = setup((page: number) =>
      page === 0
        ? Promise.resolve({ data: ['page 0'], meta: { totalItems: 20 } })
        : secondPage.promise,
    );
    await waitFor(() => expect(result.current.items).toEqual(['page 0']));

    act(() => result.current.handlers.onPageChange(null, 1));

    expect(result.current.isPending).toBe(false);
    expect(result.current.items).toEqual(['page 0']);
  });

  it('drops the previous rows while a changed filter loads', async () => {
    let filter = 'all';
    const filtered = deferred<{
      data: string[];
      meta: { totalItems: number };
    }>();
    const { result, rerender } = setup(
      () =>
        filter === 'all'
          ? Promise.resolve({ data: ['all'], meta: { totalItems: 1 } })
          : filtered.promise,
      () => ['items', filter],
    );
    await waitFor(() => expect(result.current.items).toEqual(['all']));

    filter = 'some';
    rerender();

    expect(result.current.isPending).toBe(true);
    expect(result.current.items).toEqual([]);
    filtered.resolve({ data: ['some'], meta: { totalItems: 1 } });
    await waitFor(() => expect(result.current.items).toEqual(['some']));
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

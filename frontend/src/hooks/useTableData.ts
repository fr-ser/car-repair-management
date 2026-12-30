import { useQuery } from '@tanstack/react-query';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import useNotification from '@/src/hooks/notification/useNotification';

const SEARCH_DELAY_MS = 500;
export const ROWS_PER_PAGE_OPTIONS = [10, 25, 100];

type FetchFn<T> = (
  page: number,
  limit: number,
  search: string,
) => Promise<{ data: T[]; meta: { totalItems: number } }>;

type TableDataOptions = { defaultRowsPerPage?: number };

/**
 * The page, the rows per page and the search are kept in the URL (`?page=2&rows=25&search=...`),
 * so they are still there after going back to the list or reloading it.
 * So a route can only have one table.
 *
 * `queryKey` names the table's query; an array also holds the filters
 * `fetchFn` depends on besides page and search (e.g. `['items', filter]`)
 */
export default function useTableData<T>(
  queryKey: string | readonly unknown[],
  fetchFn: FetchFn<T>,
  { defaultRowsPerPage = 10 }: TableDataOptions = {},
) {
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('search') ?? '';
  // counted from 1 in the URL and from 0 in the table
  const page = Math.max(
    0,
    (Number.parseInt(searchParams.get('page') ?? '') || 1) - 1,
  );
  const rowsParam = Number(searchParams.get('rows'));
  const rowsPerPage = ROWS_PER_PAGE_OPTIONS.includes(rowsParam)
    ? rowsParam
    : defaultRowsPerPage;

  const updateParams = React.useCallback(
    (changes: { page?: number; rows?: number; search?: string }) => {
      setSearchParams(
        (params) => {
          const set = (name: string, value: string | undefined) =>
            value ? params.set(name, value) : params.delete(name);
          if ('page' in changes) {
            set('page', changes.page ? String(changes.page + 1) : undefined);
          }
          if ('rows' in changes) set('rows', String(changes.rows));
          if ('search' in changes) set('search', changes.search);
          return params;
        },
        // the back button leaves the list instead of going through all its pages
        { replace: true },
      );
    },
    [setSearchParams],
  );

  // What the user types is only applied to the URL after a pause
  const [searchTerm, setSearchTerm] = React.useState(search);
  const [applied, setApplied] = React.useState({ search, inUrl: search });
  if (search !== applied.inUrl) {
    setApplied({ search, inUrl: search });
    // changed by a link, e.g. the menu, and not by typing, which may have continued since
    if (search !== applied.search) setSearchTerm(search);
  }
  React.useEffect(() => {
    if (searchTerm === applied.search) return;
    const timer = setTimeout(() => {
      setApplied((prev) => ({ ...prev, search: searchTerm }));
      updateParams({ search: searchTerm, page: 0 });
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [searchTerm, applied.search, updateParams]);

  const { showNotification } = useNotification();
  const { t } = useTranslation();

  const baseKey = typeof queryKey === 'string' ? [queryKey] : queryKey;
  // The rows always come from the query for the current page and search,
  // so a slow response for an older page or search can never overwrite them.
  const queryResult = useQuery({
    queryKey: [...baseKey, page, rowsPerPage, search],
    queryFn: () => fetchFn(page, rowsPerPage, search),
    // While another page or search loads the previous rows stay, to avoid a
    // flicker; after a change of the filters they would be wrong, so the
    // table shows its spinner instead
    placeholderData: (previousData, previousQuery) =>
      baseKey.every((part, index) =>
        Object.is(part, previousQuery?.queryKey[index]),
      )
        ? previousData
        : undefined,
  });

  const { error } = queryResult;
  React.useEffect(() => {
    if (!error) return;
    showNotification({
      message:
        error instanceof Error ? error.message : t('common.unknownError'),
      level: 'error',
    });
  }, [error, showNotification, t]);

  const totalItems = queryResult.data?.meta.totalItems ?? 0;
  const lastPage = Math.max(0, Math.ceil(totalItems / rowsPerPage) - 1);
  // e.g. after deleting the only row of the last page, or for the URL of a list that got shorter
  const isPageMissing =
    queryResult.isSuccess && !queryResult.isPlaceholderData && page > lastPage;
  React.useEffect(() => {
    if (isPageMissing) updateParams({ page: lastPage });
  }, [isPageMissing, lastPage, updateParams]);

  const handleChangePage = (_: unknown, newPage: number) => {
    updateParams({ page: newPage });
  };

  const handleChangeRowsPerPage = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    updateParams({ rows: +event.target.value, page: 0 });
  };

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(event.target.value);
  };

  const { refetch: refetchQuery } = queryResult;
  const refetch = React.useCallback(async () => {
    await refetchQuery();
  }, [refetchQuery]);

  return {
    items: queryResult.data?.data ?? [],
    totalItems,
    isPending: queryResult.isPending,
    page,
    rowsPerPage,
    /** What the user typed, while `search` is what the rows are filtered by */
    searchTerm,
    search,
    refetch,
    handlers: {
      onPageChange: handleChangePage,
      onRowsPerPageChange: handleChangeRowsPerPage,
      onSearchChange: handleSearchChange,
    },
  };
}

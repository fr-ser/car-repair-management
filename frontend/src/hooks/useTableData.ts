import { useQuery } from '@tanstack/react-query';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import useNotification from '@/src/hooks/notification/useNotification';
import useDebounce from '@/src/hooks/useDebounce';

type FetchFn<T> = (
  page: number,
  limit: number,
  search: string,
) => Promise<{ data: T[]; meta: { totalItems: number } }>;

/**
 * `queryKey` names the table's query; an array also holds the filters
 * `fetchFn` depends on besides page and search (e.g. `['items', filter]`)
 */
export default function useTableData<T>(
  queryKey: string | readonly unknown[],
  fetchFn: FetchFn<T>,
  initialSearch = '',
) {
  const [page, setPage] = React.useState(0);
  const [rowsPerPage, setRowsPerPage] = React.useState(10);
  const [searchTerm, setSearchTerm] = React.useState(initialSearch);

  const debouncedSearchTerm = useDebounce(searchTerm, 500);
  const { showNotification } = useNotification();
  const { t } = useTranslation();

  const baseKey = typeof queryKey === 'string' ? [queryKey] : queryKey;
  // The rows always come from the query for the current page and search,
  // so a slow response for an older page or search can never overwrite them.
  const queryResult = useQuery({
    queryKey: [...baseKey, page, rowsPerPage, debouncedSearchTerm],
    queryFn: () => fetchFn(page, rowsPerPage, debouncedSearchTerm),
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

  const handleChangePage = (_: unknown, newPage: number) => {
    setPage(newPage);
  };

  const handleChangeRowsPerPage = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    setRowsPerPage(+event.target.value);
    setPage(0);
  };

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(event.target.value);
    setPage(0);
  };

  const { refetch: refetchQuery } = queryResult;
  const refetch = React.useCallback(async () => {
    await refetchQuery();
  }, [refetchQuery]);

  return {
    items: queryResult.data?.data ?? [],
    totalItems: queryResult.data?.meta.totalItems ?? 0,
    isPending: queryResult.isPending,
    page,
    rowsPerPage,
    searchTerm,
    refetch,
    handlers: {
      onPageChange: handleChangePage,
      onRowsPerPageChange: handleChangeRowsPerPage,
      onSearchChange: handleSearchChange,
    },
  };
}

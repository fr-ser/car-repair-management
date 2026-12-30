import { useQuery } from '@tanstack/react-query';

import useDebounce from '@/src/hooks/useDebounce';

/**
 * Looks for existing entities like the one that the user is entering, a moment after the last change.
 * It is only a hint, so a failed request shows no error.
 */
export default function useDuplicates<Values extends object, T>(
  entity: string,
  fetchDuplicates: (values: Values) => Promise<T[]>,
  values: Values,
  isEnabled: boolean,
): T[] {
  // as text, because a new object with the same values would restart the pause
  const json = useDebounce(JSON.stringify(values), 500);
  const { data } = useQuery({
    queryKey: ['duplicates', entity, json],
    queryFn: () => fetchDuplicates(JSON.parse(json) as Values),
    enabled: isEnabled,
  });
  return (isEnabled && data) || [];
}

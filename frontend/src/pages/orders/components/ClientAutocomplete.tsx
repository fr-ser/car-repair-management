import Autocomplete from '@mui/material/Autocomplete';
import TextField from '@mui/material/TextField';
import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { useTranslation } from 'react-i18next';

import useDebounce from '@/src/hooks/useDebounce';
import * as apiService from '@/src/services/backend-service';
import { BackendClient } from '@/src/types/backend-contracts';
import { clientOptionLabel } from '@/src/utils/clients';

type ClientAutocompleteProps = {
  clientId: number | null;
  filterClientId: number | null;
  errorMessage?: string;
  onChange: (id: number | null) => void;
};

export default function ClientAutocomplete({
  clientId,
  filterClientId,
  errorMessage,
  onChange,
}: ClientAutocompleteProps) {
  const { t } = useTranslation();
  const [search, setSearch] = React.useState('');
  const debouncedSearch = useDebounce(search, 300);

  const { data: clientsData } = useQuery({
    queryKey: ['clients', { search: debouncedSearch }],
    queryFn: () => apiService.fetchClients(0, 20, debouncedSearch),
    enabled: filterClientId == null,
  });

  const { data: selectedClientData } = useQuery({
    queryKey: ['client', clientId],
    queryFn: () => apiService.fetchClient(clientId!),
    enabled: clientId != null,
  });

  const { data: filteredClientData } = useQuery({
    queryKey: ['client', filterClientId],
    queryFn: () => apiService.fetchClient(filterClientId!),
    enabled: filterClientId != null,
  });

  const clientOptions: BackendClient[] =
    filterClientId != null
      ? filteredClientData
        ? [filteredClientData]
        : []
      : (clientsData?.data ?? []);

  const selectedClient =
    clientId != null
      ? (clientOptions.find((c) => c.id === clientId) ??
        selectedClientData ??
        null)
      : null;

  const handleChange = (
    _: React.SyntheticEvent,
    value: BackendClient | null,
  ) => {
    onChange(value?.id ?? null);
  };

  return (
    <Autocomplete
      options={clientOptions}
      getOptionLabel={(option) => clientOptionLabel(option)}
      value={selectedClient}
      onChange={handleChange}
      onInputChange={(_, value, reason) => {
        if (reason === 'input' && filterClientId == null) setSearch(value);
        else if (reason === 'clear') setSearch('');
      }}
      filterOptions={(x) => x}
      renderInput={(params) => (
        <TextField
          {...params}
          label={t('orders.client')}
          required
          error={!!errorMessage}
          helperText={errorMessage}
          slotProps={{
            ...params.slotProps,
            htmlInput: {
              ...params.slotProps.htmlInput,
              'data-testid': 'order-autocomplete-client',
            },
          }}
        />
      )}
    />
  );
}

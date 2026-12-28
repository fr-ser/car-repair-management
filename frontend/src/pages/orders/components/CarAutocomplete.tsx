import Autocomplete from '@mui/material/Autocomplete';
import TextField from '@mui/material/TextField';
import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { useTranslation } from 'react-i18next';

import useDebounce from '@/src/hooks/useDebounce';
import * as apiService from '@/src/services/backend-service';
import { BackendCar } from '@/src/types/backend-contracts';

type CarAutocompleteProps = {
  carId: number | null;
  filterClientId: number | null;
  errorMessage?: string;
  onChange: (id: number | null, clientId: number | null) => void;
};

export default function CarAutocomplete({
  carId,
  filterClientId,
  errorMessage,
  onChange,
}: CarAutocompleteProps) {
  const { t } = useTranslation();
  const [search, setSearch] = React.useState('');
  const debouncedSearch = useDebounce(search, 300);

  const { data: carsData } = useQuery({
    queryKey: [
      'cars',
      { search: debouncedSearch, clientId: filterClientId ?? undefined },
    ],
    queryFn: () =>
      apiService.fetchCars(0, 20, debouncedSearch, filterClientId ?? undefined),
  });

  const { data: selectedCarData } = useQuery({
    queryKey: ['car', carId],
    queryFn: () => apiService.fetchCar(carId!),
    enabled: carId != null,
  });

  const carOptions = carsData?.data ?? [];

  const selectedCar =
    carId != null
      ? (carOptions.find((c) => c.id === carId) ?? selectedCarData ?? null)
      : null;

  const handleChange = (_: React.SyntheticEvent, value: BackendCar | null) => {
    onChange(value?.id ?? null, value?.clientId ?? null);
  };

  return (
    <Autocomplete
      options={carOptions}
      getOptionLabel={(option) =>
        `${option.carNumber ?? ''} – ${option.licensePlate}`
      }
      value={selectedCar}
      onChange={handleChange}
      onInputChange={(_, value, reason) => {
        if (reason === 'input') setSearch(value);
        else if (reason === 'clear') setSearch('');
      }}
      filterOptions={(x) => x}
      renderInput={(params) => (
        <TextField
          {...params}
          label={t('orders.car')}
          required
          error={!!errorMessage}
          helperText={errorMessage}
          slotProps={{
            ...params.slotProps,
            htmlInput: {
              ...params.slotProps.htmlInput,
              'data-testid': 'order-autocomplete-car',
            },
          }}
        />
      )}
    />
  );
}

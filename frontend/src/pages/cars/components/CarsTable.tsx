import { DirectionsCar as CarIcon } from '@mui/icons-material';
import TableCell from '@mui/material/TableCell';
import TableRow from '@mui/material/TableRow';
import { useTranslation } from 'react-i18next';

import DataTableCard, { DeleteRowButton } from '@/src/components/DataTableCard';
import EntityLink from '@/src/components/EntityLink';
import StackedValue from '@/src/components/StackedValue';
import useConfirmation from '@/src/hooks/confirmation/useConfirmation';
import useTableAction from '@/src/hooks/useTableAction';
import useTableData from '@/src/hooks/useTableData';
import * as apiClient from '@/src/services/backend-service';
import { BackendCarWithOwner } from '@/src/types/backend-contracts';
import { clientListLabel } from '@/src/utils/clients';
import { columnFrom } from '@/src/utils/responsiveColumns';
import { tableRowStyles } from '@/src/utils/tableStyles';

type CarsTableProps = {
  handleEditCar: (carId: number) => void;
  handleCreateCar: () => void;
};

export default function CarsTable({
  handleCreateCar,
  handleEditCar,
}: CarsTableProps) {
  const { t } = useTranslation();
  const {
    items: cars,
    refetch,
    ...table
  } = useTableData<BackendCarWithOwner>('cars', (p, l, s) =>
    apiClient.fetchCars(p, l, s),
  );

  const { confirm } = useConfirmation();
  const runTableAction = useTableAction(refetch);

  async function handleDelete(car: BackendCarWithOwner) {
    const carText = `${car.licensePlate} ${car.manufacturer}`;
    const isConfirmed = await confirm({
      title: t('cars.deleteTitle', { car: carText }),
      message: `${t('cars.deleteMessage', { car: carText })} ${t('common.irreversible')}`,
    });
    if (!isConfirmed) return;

    await runTableAction(() => apiClient.deleteCar(car.id), {
      done: t('cars.deleted'),
      conflict: t('cars.deleteConflict'),
    });
  }

  return (
    <DataTableCard
      table={table}
      title={{ icon: <CarIcon />, text: t('cars.title') }}
      createButton={{
        label: t('cars.create'),
        onClick: handleCreateCar,
        testId: 'button-car-create',
      }}
      searchPlaceholder={t('cars.search')}
      header={
        <>
          <TableCell sx={columnFrom('md')}>{t('cars.carNumber')}</TableCell>
          <TableCell>{t('cars.licensePlate')}</TableCell>
          <TableCell sx={columnFrom('sm')}>{t('cars.manufacturer')}</TableCell>
          <TableCell sx={columnFrom('sm')}>{t('cars.model')}</TableCell>
          <TableCell sx={columnFrom('md')}>{t('cars.owner.title')}</TableCell>
          <TableCell>{/* placeholder for actions, e.g. delete */}</TableCell>
        </>
      }
    >
      {cars.map((car) => {
        const owner = car.client && (
          <EntityLink href={`/clients/${car.clientId}`}>
            {clientListLabel(car.client)}
          </EntityLink>
        );
        return (
          <TableRow
            key={car.id}
            hover
            style={{ cursor: 'pointer' }}
            onClick={() => handleEditCar(car.id)}
            data-testid={`car-row-${car.id}`}
            sx={tableRowStyles}
          >
            <TableCell
              data-testid={`car-number-${car.id}`}
              sx={columnFrom('md')}
            >
              {car.carNumber}
            </TableCell>
            <TableCell>
              <span data-testid={`car-license-plate-${car.id}`}>
                {car.licensePlate}
              </span>
              <StackedValue columnFrom="sm">
                {[car.manufacturer, car.model].filter(Boolean).join(' ')}
              </StackedValue>
              <StackedValue columnFrom="md">{owner}</StackedValue>
              <StackedValue columnFrom="md">{car.carNumber}</StackedValue>
            </TableCell>
            <TableCell
              data-testid={`car-manufacturer-${car.id}`}
              sx={columnFrom('sm')}
            >
              {car.manufacturer}
            </TableCell>
            <TableCell
              data-testid={`car-model-${car.id}`}
              sx={columnFrom('sm')}
            >
              {car.model}
            </TableCell>
            <TableCell
              data-testid={`car-owner-${car.id}`}
              sx={columnFrom('md')}
            >
              {owner}
            </TableCell>
            <TableCell>
              <DeleteRowButton
                onClick={() => handleDelete(car)}
                testId={`button-car-delete-${car.id}`}
              />
            </TableCell>
          </TableRow>
        );
      })}
    </DataTableCard>
  );
}

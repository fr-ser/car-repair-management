import { Receipt as ReceiptIcon } from '@mui/icons-material';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import TableCell from '@mui/material/TableCell';
import TableRow from '@mui/material/TableRow';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import DataTableCard, { DeleteRowButton } from '@/src/components/DataTableCard';
import EntityLink from '@/src/components/EntityLink';
import StackedValue from '@/src/components/StackedValue';
import useConfirmation from '@/src/hooks/confirmation/useConfirmation';
import useTableAction from '@/src/hooks/useTableAction';
import useTableData from '@/src/hooks/useTableData';
import * as apiClient from '@/src/services/backend-service';
import { BackendOrderWithPositions } from '@/src/types/backend-contracts';
import { clientDisplayName, clientOptionLabel } from '@/src/utils/clients';
import { columnFrom } from '@/src/utils/responsiveColumns';
import { tableRowStyles } from '@/src/utils/tableStyles';

type OrdersTableProps = {
  handleEditOrder: (orderId: number) => void;
  handleCreateOrder: () => void;
  initialSearch?: string;
  clientId?: number;
  onClearClientFilter?: () => void;
  carId?: number;
  onClearCarFilter?: () => void;
};

export default function OrdersTable({
  handleCreateOrder,
  handleEditOrder,
  initialSearch,
  clientId,
  onClearClientFilter,
  carId,
  onClearCarFilter,
}: OrdersTableProps) {
  const { t } = useTranslation();
  const {
    items: orders,
    refetch,
    ...table
  } = useTableData<BackendOrderWithPositions>(
    'orders',
    (p, l, s) => apiClient.fetchOrders(p, l, s, clientId, carId),
    initialSearch,
  );

  const { data: clientData } = useQuery({
    queryKey: ['client', clientId],
    queryFn: () => apiClient.fetchClient(clientId!),
    enabled: clientId != null,
  });

  const { data: carData } = useQuery({
    queryKey: ['car', carId],
    queryFn: () => apiClient.fetchCar(carId!),
    enabled: carId != null,
  });

  const { confirm } = useConfirmation();
  const runTableAction = useTableAction(refetch);

  async function handleDeleteOrder(order: BackendOrderWithPositions) {
    const isConfirmed = await confirm({
      title: t('orders.deleteTitle', { title: order.title }),
      message: `${t('orders.deleteMessage', { title: order.title })} ${t('common.irreversible')}`,
    });
    if (!isConfirmed) return;

    await runTableAction(() => apiClient.deleteOrder(order.id), {
      done: t('orders.deleted'),
    });
  }

  return (
    <DataTableCard
      table={table}
      title={{ icon: <ReceiptIcon />, text: t('orders.title') }}
      createButton={{
        label: t('orders.create'),
        onClick: handleCreateOrder,
        testId: 'button-order-create',
      }}
      searchPlaceholder={t('orders.search')}
      aboveSearch={
        (clientId || carId) && (
          <Box sx={{ mb: 1, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {clientId && (
              <Chip
                label={
                  clientData
                    ? t('orders.filter.client', {
                        client: clientDisplayName(clientData),
                      })
                    : t('orders.filter.clientLoading')
                }
                onDelete={onClearClientFilter}
                color="primary"
                variant="outlined"
                size="small"
              />
            )}
            {carId && (
              <Chip
                label={
                  carData
                    ? t('orders.filter.car', {
                        car: [carData.carNumber, carData.licensePlate]
                          .filter(Boolean)
                          .join(' – '),
                      })
                    : t('orders.filter.carLoading')
                }
                onDelete={onClearCarFilter}
                color="primary"
                variant="outlined"
                size="small"
              />
            )}
          </Box>
        )
      }
      header={
        <>
          <TableCell sx={columnFrom('md')}>{t('orders.orderNumber')}</TableCell>
          <TableCell>{t('orders.orderTitle')}</TableCell>
          <TableCell sx={columnFrom('sm')}>{t('cars.licensePlate')}</TableCell>
          <TableCell sx={columnFrom('md')}>{t('orders.client')}</TableCell>
          {/* the date has a column on all screens, the title shares the row only with the delete button */}
          <TableCell>{t('orders.date')}</TableCell>
          <TableCell>{/* actions */}</TableCell>
        </>
      }
    >
      {orders.map((order) => {
        const car = (
          <EntityLink href={`/cars/${order.carId}`}>
            {[order.car.carNumber, order.car.licensePlate]
              .filter(Boolean)
              .join(' – ')}
          </EntityLink>
        );
        const client = (
          <EntityLink href={`/clients/${order.clientId}`}>
            {clientOptionLabel(order.client)}
          </EntityLink>
        );
        return (
          <TableRow
            key={order.id}
            hover
            style={{ cursor: 'pointer' }}
            onClick={() => handleEditOrder(order.id)}
            data-testid={`order-row-${order.id}`}
            sx={tableRowStyles}
          >
            <TableCell sx={columnFrom('md')}>{order.orderNumber}</TableCell>
            <TableCell>
              {order.title}
              <StackedValue columnFrom="sm">{car}</StackedValue>
              <StackedValue columnFrom="md">{client}</StackedValue>
              <StackedValue columnFrom="md">{order.orderNumber}</StackedValue>
            </TableCell>
            <TableCell sx={columnFrom('sm')}>{car}</TableCell>
            <TableCell sx={columnFrom('md')}>{client}</TableCell>
            <TableCell sx={{ whiteSpace: 'nowrap' }}>
              {order.orderDate}
            </TableCell>
            <TableCell>
              <DeleteRowButton
                onClick={() => handleDeleteOrder(order)}
                testId={`button-order-delete-${order.id}`}
              />
            </TableCell>
          </TableRow>
        );
      })}
    </DataTableCard>
  );
}

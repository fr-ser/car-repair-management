import { Block as BlockIcon, Delete as DeleteIcon } from '@mui/icons-material';
import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import TableCell from '@mui/material/TableCell';
import TableRow from '@mui/material/TableRow';
import Tooltip from '@mui/material/Tooltip';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import DataTableCard from '@/src/components/DataTableCard';
import EntityLink from '@/src/components/EntityLink';
import IfPermitted from '@/src/components/IfPermitted';
import StackedValue from '@/src/components/StackedValue';
import useConfirmation from '@/src/hooks/confirmation/useConfirmation';
import useTableAction from '@/src/hooks/useTableAction';
import useTableData from '@/src/hooks/useTableData';
import * as apiClient from '@/src/services/backend-service';
import { BackendOverviewOrder } from '@/src/types/backend-contracts';
import { ORDER_STATUS } from '@/src/types/orders';
import { clientListLabel } from '@/src/utils/clients';
import { columnFrom } from '@/src/utils/responsiveColumns';

export function NotInvoicedOrdersTable() {
  const { t } = useTranslation();
  // in the URL like the page and the search, see useTableData
  const [searchParams, setSearchParams] = useSearchParams();
  const withoutOffer = searchParams.get('withoutOffer') === 'true';
  const {
    items: orders,
    refetch,
    ...table
  } = useTableData<BackendOverviewOrder>(
    ['not-invoiced-orders', withoutOffer],
    (p, l, s) => apiClient.fetchNotInvoicedOrders(p, l, s, withoutOffer),
  );
  const { confirm } = useConfirmation();
  const runTableAction = useTableAction(refetch);

  async function handleCancelOrder(order: BackendOverviewOrder) {
    const isConfirmed = await confirm({
      title: t('overview.cancelOrderTitle', { title: order.title }),
      message: t('overview.cancelOrderMessage', { title: order.title }),
      confirmText: t('overview.cancelOrder'),
    });
    if (!isConfirmed) return;
    await runTableAction(
      () => apiClient.updateOrder(order.id, { status: ORDER_STATUS.CANCELLED }),
      { done: t('overview.orderCancelled') },
    );
  }

  async function handleDeleteOrder(order: BackendOverviewOrder) {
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
      searchPlaceholder={t('overview.search')}
      belowSearch={
        <FormControlLabel
          control={
            <Checkbox
              checked={withoutOffer}
              onChange={(event) => {
                const { checked } = event.target;
                setSearchParams(
                  (params) => {
                    if (checked) params.set('withoutOffer', 'true');
                    else params.delete('withoutOffer');
                    params.delete('page');
                    return params;
                  },
                  { replace: true },
                );
              }}
            />
          }
          label={t('overview.hideOrdersWithOffer')}
          sx={{ mt: -1, mb: 1 }}
        />
      }
      hasFixedLayout
      header={
        <>
          <TableCell sx={{ ...columnFrom('md'), width: 140 }}>
            {t('orders.orderNumber')}
          </TableCell>
          <TableCell>{t('orders.orderTitle')}</TableCell>
          {/* the car has a column from md on: on smaller screens the title and the client need the room */}
          <TableCell sx={columnFrom('md')}>{t('orders.car')}</TableCell>
          <TableCell>{t('overview.clientOrCompany')}</TableCell>
          <TableCell sx={{ ...columnFrom('sm'), width: 120 }}>
            {t('orders.date')}
          </TableCell>
          {/* on phones the buttons are stacked */}
          <TableCell sx={{ width: { xs: 48, sm: 96 } }}>
            {/* actions */}
          </TableCell>
        </>
      }
    >
      {orders.map((order) => {
        const orderNumber = (
          <EntityLink href={`/orders/${order.id}`}>
            {order.orderNumber}
          </EntityLink>
        );
        const car = (
          <EntityLink href={`/cars/${order.carId}`}>
            {[order.car.carNumber, order.car.licensePlate]
              .filter(Boolean)
              .join(' – ')}
          </EntityLink>
        );
        return (
          <TableRow
            key={order.id}
            data-testid={`not-invoiced-order-row-${order.id}`}
          >
            <TableCell sx={columnFrom('md')}>{orderNumber}</TableCell>
            <TableCell>
              {order.title}
              <StackedValue columnFrom="sm">{order.orderDate}</StackedValue>
              <StackedValue columnFrom="md">{car}</StackedValue>
              <StackedValue columnFrom="md">{orderNumber}</StackedValue>
            </TableCell>
            <TableCell sx={columnFrom('md')}>{car}</TableCell>
            <TableCell>
              <EntityLink href={`/clients/${order.clientId}`}>
                {clientListLabel(order.client)}
              </EntityLink>
            </TableCell>
            <TableCell sx={{ ...columnFrom('sm'), whiteSpace: 'nowrap' }}>
              {order.orderDate}
            </TableCell>
            <TableCell>
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: { xs: 'column', sm: 'row' },
                  alignItems: 'center',
                }}
              >
                <IfPermitted permission="data:edit">
                  <Tooltip title={t('overview.cancelOrder')}>
                    <IconButton
                      size="small"
                      onClick={() => handleCancelOrder(order)}
                      aria-label={t('overview.cancelOrder')}
                      data-testid={`button-order-cancel-${order.id}`}
                    >
                      <BlockIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </IfPermitted>
                <IfPermitted permission="data:delete">
                  <Tooltip title={t('overview.deleteOrder')}>
                    <IconButton
                      size="small"
                      color="error"
                      onClick={() => handleDeleteOrder(order)}
                      aria-label={t('overview.deleteOrder')}
                      data-testid={`button-order-delete-${order.id}`}
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </IfPermitted>
              </Box>
            </TableCell>
          </TableRow>
        );
      })}
    </DataTableCard>
  );
}

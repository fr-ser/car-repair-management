import {
  Block as BlockIcon,
  Delete as DeleteIcon,
  Search as SearchIcon,
} from '@mui/icons-material';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Checkbox from '@mui/material/Checkbox';
import CircularProgress from '@mui/material/CircularProgress';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TablePagination from '@mui/material/TablePagination';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import EntityLink from '@/src/components/EntityLink';
import StackedValue from '@/src/components/StackedValue';
import useConfirmation from '@/src/hooks/confirmation/useConfirmation';
import useNotification from '@/src/hooks/notification/useNotification';
import useTableData from '@/src/hooks/useTableData';
import * as apiClient from '@/src/services/backend-service';
import { BackendOverviewOrder } from '@/src/types/backend-contracts';
import { ORDER_STATUS } from '@/src/types/orders';
import { clientOptionLabel } from '@/src/utils/clients';
import { columnFrom, fitOnPhoneSx } from '@/src/utils/responsiveColumns';

export function NotInvoicedOrdersTable() {
  const { t } = useTranslation();
  const [withoutOffer, setWithoutOffer] = useState(false);
  const {
    items: orders,
    totalItems,
    isPending,
    page,
    rowsPerPage,
    searchTerm,
    refetch,
    handlers,
  } = useTableData<BackendOverviewOrder>(
    ['not-invoiced-orders', withoutOffer],
    (p, l, s) => apiClient.fetchNotInvoicedOrders(p, l, s, withoutOffer),
  );
  const { confirm } = useConfirmation();
  const { showNotification } = useNotification();

  async function runOrderAction(action: () => Promise<unknown>, done: string) {
    try {
      await action();
    } catch (error) {
      showNotification({
        level: 'error',
        message:
          error instanceof Error ? error.message : t('common.unknownError'),
      });
      return;
    }
    showNotification({ message: done });
    await refetch();
  }

  async function handleCancelOrder(order: BackendOverviewOrder) {
    const isConfirmed = await confirm({
      title: t('overview.cancelOrderTitle', { title: order.title }),
      message: t('overview.cancelOrderMessage', { title: order.title }),
      confirmText: t('overview.cancelOrder'),
    });
    if (!isConfirmed) return;
    await runOrderAction(
      () => apiClient.updateOrder(order.id, { status: ORDER_STATUS.CANCELLED }),
      t('overview.orderCancelled'),
    );
  }

  async function handleDeleteOrder(order: BackendOverviewOrder) {
    const isConfirmed = await confirm({
      title: t('orders.deleteTitle', { title: order.title }),
      message: `${t('orders.deleteMessage', { title: order.title })} ${t('common.irreversible')}`,
    });
    if (!isConfirmed) return;
    await runOrderAction(
      () => apiClient.deleteOrder(order.id),
      t('orders.deleted'),
    );
  }

  return (
    <Grid sx={{ xs: 12 }}>
      <Card elevation={2}>
        <CardContent>
          <TextField
            fullWidth
            placeholder={t('overview.search')}
            value={searchTerm}
            onChange={handlers.onSearchChange}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              },
            }}
            sx={{ mb: 1 }}
          />
          <FormControlLabel
            control={
              <Checkbox
                checked={withoutOffer}
                onChange={(event) => {
                  setWithoutOffer(event.target.checked);
                  handlers.onPageChange(null, 0);
                }}
              />
            }
            label={t('overview.hideOrdersWithOffer')}
            sx={{ mb: 1 }}
          />

          {isPending ? (
            <div style={{ textAlign: 'center', padding: '2rem' }}>
              <CircularProgress />
            </div>
          ) : (
            <Box>
              <TableContainer component={Paper}>
                {/*
                  The column widths are set per screen size instead of following the content, so the
                  title and the client share the room on phones.
                  The columns that do not fit on smaller screens are shown below the title there.
                */}
                <Table sx={{ ...fitOnPhoneSx, tableLayout: 'fixed' }}>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ ...columnFrom('md'), width: 140 }}>
                        {t('orders.orderNumber')}
                      </TableCell>
                      <TableCell>{t('orders.orderTitle')}</TableCell>
                      {/* the car has a column from md on: on smaller screens the title and the client need the room */}
                      <TableCell sx={columnFrom('md')}>
                        {t('orders.car')}
                      </TableCell>
                      <TableCell>{t('overview.clientOrCompany')}</TableCell>
                      <TableCell sx={{ ...columnFrom('sm'), width: 120 }}>
                        {t('orders.date')}
                      </TableCell>
                      {/* on phones the buttons are stacked */}
                      <TableCell sx={{ width: { xs: 48, sm: 96 } }}>
                        {/* actions */}
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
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
                          <TableCell sx={columnFrom('md')}>
                            {orderNumber}
                          </TableCell>
                          <TableCell>
                            {order.title}
                            <StackedValue columnFrom="sm">
                              {order.orderDate}
                            </StackedValue>
                            <StackedValue columnFrom="md">{car}</StackedValue>
                            <StackedValue columnFrom="md">
                              {orderNumber}
                            </StackedValue>
                          </TableCell>
                          <TableCell sx={columnFrom('md')}>{car}</TableCell>
                          <TableCell>
                            <EntityLink href={`/clients/${order.clientId}`}>
                              {clientOptionLabel(order.client)}
                            </EntityLink>
                          </TableCell>
                          <TableCell
                            sx={{ ...columnFrom('sm'), whiteSpace: 'nowrap' }}
                          >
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
                            </Box>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
              <TablePagination
                rowsPerPageOptions={[10, 25, 100]}
                component="div"
                count={totalItems}
                rowsPerPage={rowsPerPage}
                page={page}
                onPageChange={handlers.onPageChange}
                onRowsPerPageChange={handlers.onRowsPerPageChange}
                sx={{
                  '& .MuiTablePagination-selectLabel': {
                    display: { xs: 'none', sm: 'block' },
                  },
                  '& .MuiInputBase-root': {
                    display: { xs: 'none', sm: 'flex' },
                  },
                }}
              />
            </Box>
          )}
        </CardContent>
      </Card>
    </Grid>
  );
}

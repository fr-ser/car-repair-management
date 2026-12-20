import {
  AddBox as AddBoxIcon,
  Delete as DeleteIcon,
  OpenInNew as OpenInNewIcon,
  Receipt as ReceiptIcon,
  Search as SearchIcon,
} from '@mui/icons-material';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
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
import Typography from '@mui/material/Typography';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import useConfirmation from '@/src/hooks/confirmation/useConfirmation';
import useNotification from '@/src/hooks/notification/useNotification';
import useTableData from '@/src/hooks/useTableData';
import * as apiClient from '@/src/services/backend-service';
import { BackendOrderWithPositions } from '@/src/types/backend-contracts';
import { ORDER_STATUS } from '@/src/types/orders';
import { clientDisplayName, clientOptionLabel } from '@/src/utils/clients';
import { orderStatusLabel } from '@/src/utils/labels';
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

function statusColor(
  status: string,
): 'warning' | 'success' | 'error' | 'default' {
  if (status === ORDER_STATUS.DONE) return 'success';
  if (status === ORDER_STATUS.IN_PROGRESS) return 'warning';
  if (status === ORDER_STATUS.CANCELLED) return 'error';
  return 'default';
}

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
    totalItems,
    isPending,
    page,
    rowsPerPage,
    searchTerm,
    refetch,
    handlers,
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
  const { showNotification } = useNotification();

  async function handleDeleteOrder(order: BackendOrderWithPositions) {
    const isConfirmed = await confirm({
      title: t('orders.deleteTitle', { title: order.title }),
      message: `${t('orders.deleteMessage', { title: order.title })} ${t('common.irreversible')}`,
    });
    if (!isConfirmed) return;

    await apiClient.deleteOrder(order.id);
    showNotification({ message: t('orders.deleted') });
    await refetch();
  }

  return (
    <Grid sx={{ xs: 12 }}>
      <Card elevation={2}>
        <CardHeader
          title={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <ReceiptIcon />
              <Typography variant="h6" component="h3" sx={{ fontWeight: 500 }}>
                {t('orders.title')}
              </Typography>
            </Box>
          }
          action={
            <Button
              variant="contained"
              color="secondary"
              startIcon={<AddBoxIcon />}
              size="small"
              onClick={handleCreateOrder}
              data-testid="button-order-create"
              sx={{ width: { xs: '100%', sm: 'auto' } }}
            >
              {t('orders.create')}
            </Button>
          }
          sx={{
            pb: 1,
            flexWrap: { xs: 'wrap', sm: 'nowrap' },
            '& .MuiCardHeader-action': {
              width: { xs: '100%', sm: 'auto' },
              mt: { xs: 0, sm: '-4px' },
              mr: { xs: 0, sm: '-8px' },
              mb: { xs: 0.5, sm: '-4px' },
            },
          }}
        />
        <CardContent sx={{ pt: 0 }}>
          {(clientId || carId) && (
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
          )}
          <TextField
            fullWidth
            placeholder={t('orders.search')}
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
            sx={{ mb: 2 }}
          />

          {isPending ? (
            <div style={{ textAlign: 'center', padding: '2rem' }}>
              <CircularProgress />
            </div>
          ) : (
            <Box>
              <TableContainer component={Paper}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell
                        sx={{ display: { xs: 'none', md: 'table-cell' } }}
                      >
                        {t('orders.orderNumber')}
                      </TableCell>
                      <TableCell>{t('orders.orderTitle')}</TableCell>
                      <TableCell
                        sx={{ display: { xs: 'none', sm: 'table-cell' } }}
                      >
                        {t('cars.licensePlate')}
                      </TableCell>
                      <TableCell
                        sx={{ display: { xs: 'none', md: 'table-cell' } }}
                      >
                        {t('orders.client')}
                      </TableCell>
                      <TableCell
                        sx={{ display: { xs: 'none', sm: 'table-cell' } }}
                      >
                        {t('orders.date')}
                      </TableCell>
                      <TableCell>{t('orders.statusLabel')}</TableCell>
                      <TableCell>{/* actions */}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {orders.map((order) => (
                      <TableRow
                        key={order.id}
                        hover
                        style={{ cursor: 'pointer' }}
                        onClick={() => handleEditOrder(order.id)}
                        data-testid={`order-row-${order.id}`}
                        sx={tableRowStyles}
                      >
                        <TableCell
                          sx={{ display: { xs: 'none', md: 'table-cell' } }}
                        >
                          {order.orderNumber}
                        </TableCell>
                        <TableCell>{order.title}</TableCell>
                        <TableCell
                          sx={{ display: { xs: 'none', sm: 'table-cell' } }}
                        >
                          <Box
                            component="span"
                            sx={{
                              display: 'inline-flex',
                              alignItems: 'center',
                            }}
                          >
                            {[order.car.carNumber, order.car.licensePlate]
                              .filter(Boolean)
                              .join(' – ')}
                            <Tooltip title={t('common.openInNewTab')}>
                              <IconButton
                                component="a"
                                href={`/cars/${order.carId}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                size="small"
                                sx={{
                                  p: 0.25,
                                  ml: 0.5,
                                  color: 'action.active',
                                }}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <OpenInNewIcon sx={{ fontSize: 14 }} />
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </TableCell>
                        <TableCell
                          sx={{ display: { xs: 'none', md: 'table-cell' } }}
                        >
                          <Box
                            component="span"
                            sx={{
                              display: 'inline-flex',
                              alignItems: 'center',
                            }}
                          >
                            {clientOptionLabel(order.client)}
                            <Tooltip title={t('common.openInNewTab')}>
                              <IconButton
                                component="a"
                                href={`/clients/${order.clientId}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                size="small"
                                sx={{
                                  p: 0.25,
                                  ml: 0.5,
                                  color: 'action.active',
                                }}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <OpenInNewIcon sx={{ fontSize: 14 }} />
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </TableCell>
                        <TableCell
                          sx={{ display: { xs: 'none', sm: 'table-cell' } }}
                        >
                          {order.orderDate}
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={orderStatusLabel(order.status, t)}
                            color={statusColor(order.status)}
                            size="small"
                          />
                        </TableCell>
                        <TableCell>
                          <IconButton
                            className="deleteButton"
                            edge="end"
                            size="small"
                            onClick={(event) => {
                              event.stopPropagation();
                              handleDeleteOrder(order);
                            }}
                            color="error"
                            data-testid={`button-order-delete-${order.id}`}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              <TablePagination
                rowsPerPageOptions={[3, 10, 25, 100]}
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

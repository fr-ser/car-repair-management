import {
  AddBox as AddBoxIcon,
  Delete as DeleteIcon,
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
import Typography from '@mui/material/Typography';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import EntityLink from '@/src/components/EntityLink';
import StackedValue from '@/src/components/StackedValue';
import useConfirmation from '@/src/hooks/confirmation/useConfirmation';
import useNotification from '@/src/hooks/notification/useNotification';
import useTableData from '@/src/hooks/useTableData';
import * as apiClient from '@/src/services/backend-service';
import { BackendOrderWithPositions } from '@/src/types/backend-contracts';
import { clientDisplayName, clientOptionLabel } from '@/src/utils/clients';
import { columnFrom, fitOnPhoneSx } from '@/src/utils/responsiveColumns';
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
                {/* the columns that do not fit on smaller screens are shown below the title there */}
                <Table sx={fitOnPhoneSx}>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={columnFrom('md')}>
                        {t('orders.orderNumber')}
                      </TableCell>
                      <TableCell>{t('orders.orderTitle')}</TableCell>
                      <TableCell sx={columnFrom('sm')}>
                        {t('cars.licensePlate')}
                      </TableCell>
                      <TableCell sx={columnFrom('md')}>
                        {t('orders.client')}
                      </TableCell>
                      {/* the date has a column on all screens, the title shares the row only with the delete button */}
                      <TableCell>{t('orders.date')}</TableCell>
                      <TableCell>{/* actions */}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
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
                          <TableCell sx={columnFrom('md')}>
                            {order.orderNumber}
                          </TableCell>
                          <TableCell>
                            {order.title}
                            <StackedValue columnFrom="sm">{car}</StackedValue>
                            <StackedValue columnFrom="md">
                              {client}
                            </StackedValue>
                            <StackedValue columnFrom="md">
                              {order.orderNumber}
                            </StackedValue>
                          </TableCell>
                          <TableCell sx={columnFrom('sm')}>{car}</TableCell>
                          <TableCell sx={columnFrom('md')}>{client}</TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            {order.orderDate}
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
                      );
                    })}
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

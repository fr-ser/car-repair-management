import {
  OpenInNew as OpenInNewIcon,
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

import useTableData from '@/src/hooks/useTableData';
import * as apiClient from '@/src/services/backend-service';
import { BackendOverviewOrder } from '@/src/types/backend-contracts';
import { clientOptionLabel } from '@/src/utils/clients';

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
    handlers,
  } = useTableData<BackendOverviewOrder>(
    ['not-invoiced-orders', withoutOffer],
    (p, l, s) => apiClient.fetchNotInvoicedOrders(p, l, s, withoutOffer),
  );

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
                        {t('orders.car')}
                      </TableCell>
                      <TableCell>{t('overview.clientOrCompany')}</TableCell>
                      <TableCell
                        sx={{ display: { xs: 'none', sm: 'table-cell' } }}
                      >
                        {t('orders.date')}
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {orders.map((order) => (
                      <TableRow key={order.id}>
                        <TableCell
                          sx={{ display: { xs: 'none', md: 'table-cell' } }}
                        >
                          <EntityLink href={`/orders/${order.id}`}>
                            {order.orderNumber}
                          </EntityLink>
                        </TableCell>
                        <TableCell>{order.title}</TableCell>
                        <TableCell
                          sx={{ display: { xs: 'none', sm: 'table-cell' } }}
                        >
                          <EntityLink href={`/cars/${order.carId}`}>
                            {[order.car.carNumber, order.car.licensePlate]
                              .filter(Boolean)
                              .join(' – ')}
                          </EntityLink>
                        </TableCell>
                        <TableCell>
                          <EntityLink href={`/clients/${order.clientId}`}>
                            {clientOptionLabel(order.client)}
                          </EntityLink>
                        </TableCell>
                        <TableCell
                          sx={{ display: { xs: 'none', sm: 'table-cell' } }}
                        >
                          {order.orderDate}
                        </TableCell>
                      </TableRow>
                    ))}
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

function EntityLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center' }}>
      {children}
      <Tooltip title={t('common.openInNewTab')}>
        <IconButton
          component="a"
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          size="small"
          sx={{ p: 0.25, ml: 0.5, color: 'action.active' }}
        >
          <OpenInNewIcon sx={{ fontSize: 14 }} />
        </IconButton>
      </Tooltip>
    </Box>
  );
}

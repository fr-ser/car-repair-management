import {
  AddBox as AddBoxIcon,
  DirectionsCar as CarIcon,
  Delete as DeleteIcon,
  Search as SearchIcon,
} from '@mui/icons-material';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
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
import { useTranslation } from 'react-i18next';

import EntityLink from '@/src/components/EntityLink';
import StackedValue from '@/src/components/StackedValue';
import useConfirmation from '@/src/hooks/confirmation/useConfirmation';
import useTableAction from '@/src/hooks/useTableAction';
import useTableData from '@/src/hooks/useTableData';
import * as apiClient from '@/src/services/backend-service';
import { BackendCarWithOwner } from '@/src/types/backend-contracts';
import { clientListLabel } from '@/src/utils/clients';
import { columnFrom, fitOnPhoneSx } from '@/src/utils/responsiveColumns';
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
    totalItems,
    isPending,
    page,
    rowsPerPage,
    searchTerm,
    refetch,
    handlers,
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
    <Grid sx={{ xs: 12, lg: 4 }}>
      <Card elevation={2}>
        <CardHeader
          title={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <CarIcon />
              <Typography variant="h6" component="h3" sx={{ fontWeight: 500 }}>
                {t('cars.title')}
              </Typography>
            </Box>
          }
          action={
            <Button
              variant="contained"
              color="secondary"
              startIcon={<AddBoxIcon />}
              size="small"
              onClick={handleCreateCar}
              data-testid="button-car-create"
              sx={{ width: { xs: '100%', sm: 'auto' } }}
            >
              {t('cars.create')}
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
          <TextField
            fullWidth
            placeholder={t('cars.search')}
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
                {/* the columns that do not fit on smaller screens are shown below the main value there */}
                <Table sx={fitOnPhoneSx}>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={columnFrom('md')}>
                        {t('cars.carNumber')}
                      </TableCell>
                      <TableCell>{t('cars.licensePlate')}</TableCell>
                      <TableCell sx={columnFrom('sm')}>
                        {t('cars.manufacturer')}
                      </TableCell>
                      <TableCell sx={columnFrom('sm')}>
                        {t('cars.model')}
                      </TableCell>
                      <TableCell sx={columnFrom('md')}>
                        {t('cars.owner.title')}
                      </TableCell>
                      <TableCell>
                        {/* placeholder for actions, e.g. delete */}
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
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
                              {[car.manufacturer, car.model]
                                .filter(Boolean)
                                .join(' ')}
                            </StackedValue>
                            <StackedValue columnFrom="md">{owner}</StackedValue>
                            <StackedValue columnFrom="md">
                              {car.carNumber}
                            </StackedValue>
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
                            <IconButton
                              className="deleteButton"
                              edge="end"
                              size="small"
                              onClick={(event) => {
                                event.stopPropagation();
                                handleDelete(car);
                              }}
                              color="error"
                              data-testid={`button-car-delete-${car.id}`}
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

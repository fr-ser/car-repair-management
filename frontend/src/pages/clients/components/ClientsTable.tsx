import {
  AddBox as AddBoxIcon,
  Delete as DeleteIcon,
  People as PeopleIcon,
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

import StackedValue from '@/src/components/StackedValue';
import useConfirmation from '@/src/hooks/confirmation/useConfirmation';
import useTableAction from '@/src/hooks/useTableAction';
import useTableData from '@/src/hooks/useTableData';
import * as apiClient from '@/src/services/backend-service';
import { BackendClient } from '@/src/types/backend-contracts';
import { columnFrom, fitOnPhoneSx } from '@/src/utils/responsiveColumns';
import { tableRowStyles } from '@/src/utils/tableStyles';

type ClientsTableProps = {
  handleEditClient: (clientId: number) => void;
  handleCreateClient: () => void;
};

export default function ClientsTable({
  handleCreateClient,
  handleEditClient,
}: ClientsTableProps) {
  const { t } = useTranslation();
  const {
    items: clients,
    totalItems,
    isPending,
    page,
    rowsPerPage,
    searchTerm,
    refetch,
    handlers,
  } = useTableData<BackendClient>('clients', (p, l, s) =>
    apiClient.fetchClients(p, l, s),
  );

  const { confirm } = useConfirmation();
  const runTableAction = useTableAction(refetch);

  async function handleDeleteClient(client: BackendClient) {
    const clientText = `${client.firstName ?? ''} ${client.lastName ?? ''} ${client.company ?? ''}`;
    const isConfirmed = await confirm({
      title: t('clients.deleteTitle', { client: clientText }),
      message: `${t('clients.deleteMessage', { client: clientText })} ${t('common.irreversible')}`,
    });
    if (!isConfirmed) return;

    await runTableAction(() => apiClient.deleteClient(client.id), {
      done: t('clients.deleted'),
      conflict: t('clients.deleteConflict'),
    });
  }

  return (
    <Grid sx={{ xs: 12, lg: 4 }}>
      <Card elevation={2}>
        <CardHeader
          title={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <PeopleIcon />
              <Typography variant="h6" component="h3" sx={{ fontWeight: 500 }}>
                {t('clients.title')}
              </Typography>
            </Box>
          }
          action={
            <Button
              variant="contained"
              color="secondary"
              startIcon={<AddBoxIcon />}
              size="small"
              onClick={handleCreateClient}
              data-testid="button-client-create"
              sx={{ width: { xs: '100%', sm: 'auto' } }}
            >
              {t('clients.create')}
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
            placeholder={t('clients.search')}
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
                        {t('clients.clientNumber')}
                      </TableCell>
                      <TableCell>{t('clients.name')}</TableCell>
                      <TableCell>{t('clients.company')}</TableCell>
                      <TableCell>
                        {/* placeholder for actions, e.g. delete */}
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {clients.map((client) => (
                      <TableRow
                        key={client.id}
                        hover
                        style={{ cursor: 'pointer' }}
                        onClick={() => handleEditClient(client.id)}
                        data-testid={`client-row-${client.id}`}
                        sx={tableRowStyles}
                      >
                        <TableCell
                          data-testid={`client-number-${client.id}`}
                          sx={columnFrom('md')}
                        >
                          {client.clientNumber}
                        </TableCell>
                        <TableCell>
                          <span data-testid={`client-name-${client.id}`}>
                            {client.firstName}&nbsp;
                            {client.lastName}
                          </span>
                          <StackedValue columnFrom="md">
                            {client.clientNumber}
                          </StackedValue>
                        </TableCell>
                        <TableCell data-testid={`client-company-${client.id}`}>
                          {client.company}
                        </TableCell>
                        <TableCell>
                          <IconButton
                            className="deleteButton"
                            edge="end"
                            size="small"
                            onClick={(event) => {
                              event.stopPropagation();
                              handleDeleteClient(client);
                            }}
                            color="error"
                            data-testid={`button-client-delete-${client.id}`}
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

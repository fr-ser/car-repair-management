import { People as PeopleIcon } from '@mui/icons-material';
import TableCell from '@mui/material/TableCell';
import TableRow from '@mui/material/TableRow';
import { useTranslation } from 'react-i18next';

import DataTableCard, { DeleteRowButton } from '@/src/components/DataTableCard';
import StackedValue from '@/src/components/StackedValue';
import useConfirmation from '@/src/hooks/confirmation/useConfirmation';
import useTableAction from '@/src/hooks/useTableAction';
import useTableData from '@/src/hooks/useTableData';
import * as apiClient from '@/src/services/backend-service';
import { BackendClient } from '@/src/types/backend-contracts';
import { columnFrom } from '@/src/utils/responsiveColumns';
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
    refetch,
    ...table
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
    <DataTableCard
      table={table}
      title={{ icon: <PeopleIcon />, text: t('clients.title') }}
      createButton={{
        label: t('clients.create'),
        onClick: handleCreateClient,
        testId: 'button-client-create',
      }}
      searchPlaceholder={t('clients.search')}
      header={
        <>
          <TableCell sx={columnFrom('md')}>
            {t('clients.clientNumber')}
          </TableCell>
          <TableCell>{t('clients.name')}</TableCell>
          <TableCell>{t('clients.company')}</TableCell>
          <TableCell>{/* placeholder for actions, e.g. delete */}</TableCell>
        </>
      }
    >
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
            <StackedValue columnFrom="md">{client.clientNumber}</StackedValue>
          </TableCell>
          <TableCell data-testid={`client-company-${client.id}`}>
            {client.company}
          </TableCell>
          <TableCell>
            <DeleteRowButton
              onClick={() => handleDeleteClient(client)}
              testId={`button-client-delete-${client.id}`}
            />
          </TableCell>
        </TableRow>
      ))}
    </DataTableCard>
  );
}

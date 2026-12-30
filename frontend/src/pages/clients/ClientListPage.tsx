import { Box } from '@mui/material';

import useDetailsRoute from '@/src/hooks/useDetailsRoute';

import ClientsTable from './components/ClientsTable';
import ClientDetailsModal from './components/modals/ClientDetailsModal';

export default function ClientListPage() {
  const details = useDetailsRoute('/clients');

  return (
    <Box>
      <ClientsTable
        handleEditClient={details.open}
        handleCreateClient={details.create}
      />
      <ClientDetailsModal
        selectedClientId={details.selectedId}
        isOpen={details.isOpen}
        onClose={details.close}
        onCreated={details.onCreated}
      />
    </Box>
  );
}

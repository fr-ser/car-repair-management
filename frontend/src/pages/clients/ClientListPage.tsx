import { Box } from '@mui/material';
import { useNavigate, useParams } from 'react-router-dom';

import { NEW_ENTITY_ID } from '@/src/utils/routes';

import ClientsTable from './components/ClientsTable';
import ClientDetailsModal from './components/modals/ClientDetailsModal';

export default function ClientListPage() {
  const { id: idParam } = useParams();
  const navigate = useNavigate();

  const modalOpen = !!idParam;
  const selectedId =
    idParam && idParam !== NEW_ENTITY_ID ? Number(idParam) : undefined;

  const handleOpen = (clientId: number) => navigate(`/clients/${clientId}`);
  const handleCreate = () => navigate(`/clients/${NEW_ENTITY_ID}`);
  // replaces the new client in the history, so going back does not open an empty form
  const handleCreated = (clientId: number) =>
    navigate(`/clients/${clientId}`, { replace: true });
  const handleClose = () => navigate('/clients', { replace: true });

  return (
    <Box>
      <ClientsTable
        handleEditClient={handleOpen}
        handleCreateClient={handleCreate}
      />
      <ClientDetailsModal
        selectedClientId={selectedId}
        isOpen={modalOpen}
        onClose={handleClose}
        onCreated={handleCreated}
      />
    </Box>
  );
}

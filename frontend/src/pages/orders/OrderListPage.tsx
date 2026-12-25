import { Box } from '@mui/material';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { NEW_ENTITY_ID } from '@/src/utils/routes';

import OrderDetailsModal from './components/OrderDetailsModal';
import OrdersTable from './components/OrdersTable';

export default function OrderListPage() {
  const { id: idParam } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialSearch = searchParams.get('search') ?? undefined;
  const clientIdParam = searchParams.get('clientId');
  const clientId = clientIdParam ? Number(clientIdParam) : undefined;
  const carIdParam = searchParams.get('carId');
  const carId = carIdParam ? Number(carIdParam) : undefined;

  const modalOpen = !!idParam;
  const selectedId =
    idParam && idParam !== NEW_ENTITY_ID ? Number(idParam) : undefined;

  const handleOpen = (orderId: number) => navigate(`/orders/${orderId}`);
  const handleCreate = () => navigate(`/orders/${NEW_ENTITY_ID}`);
  // replaces the new order in the history, so going back does not open an empty form
  const handleCreated = (orderId: number) =>
    navigate(`/orders/${orderId}`, { replace: true });
  const handleClose = () => navigate('/orders', { replace: true });

  return (
    <Box>
      <OrdersTable
        handleEditOrder={handleOpen}
        handleCreateOrder={handleCreate}
        initialSearch={initialSearch}
        clientId={clientId}
        onClearClientFilter={
          clientId ? () => navigate('/orders', { replace: true }) : undefined
        }
        carId={carId}
        onClearCarFilter={
          carId ? () => navigate('/orders', { replace: true }) : undefined
        }
      />
      <OrderDetailsModal
        selectedOrderId={selectedId}
        isOpen={modalOpen}
        onClose={handleClose}
        onCreated={handleCreated}
        initialCarId={carId}
        initialClientId={clientId}
      />
    </Box>
  );
}

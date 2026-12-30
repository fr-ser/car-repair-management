import { Box } from '@mui/material';
import { useNavigate, useSearchParams } from 'react-router-dom';

import useDetailsRoute from '@/src/hooks/useDetailsRoute';

import OrderDetailsModal from './components/OrderDetailsModal';
import OrdersTable from './components/OrdersTable';

export default function OrderListPage() {
  const details = useDetailsRoute('/orders', ['clientId', 'carId']);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const clientIdParam = searchParams.get('clientId');
  const clientId = clientIdParam ? Number(clientIdParam) : undefined;
  const carIdParam = searchParams.get('carId');
  const carId = carIdParam ? Number(carIdParam) : undefined;

  return (
    <Box>
      <OrdersTable
        handleEditOrder={details.open}
        handleCreateOrder={details.create}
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
        selectedOrderId={details.selectedId}
        isOpen={details.isOpen}
        onClose={details.close}
        onCreated={details.onCreated}
        initialCarId={carId}
        initialClientId={clientId}
      />
    </Box>
  );
}

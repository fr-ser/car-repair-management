import { Box } from '@mui/material';
import { useSearchParams } from 'react-router-dom';

import useDetailsRoute from '@/src/hooks/useDetailsRoute';

import CarDetailsModal from './components/CarDetailsModal';
import CarsTable from './components/CarsTable';

export default function CarListPage() {
  const details = useDetailsRoute('/cars');

  const [searchParams] = useSearchParams();
  const clientIdParam = searchParams.get('clientId');
  const initialClientId = clientIdParam ? Number(clientIdParam) : undefined;

  return (
    <Box>
      <CarsTable
        handleEditCar={details.open}
        handleCreateCar={details.create}
      />
      <CarDetailsModal
        selectedCarId={details.selectedId}
        isOpen={details.isOpen}
        onClose={details.close}
        onCreated={details.onCreated}
        initialClientId={initialClientId}
      />
    </Box>
  );
}

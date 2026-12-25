import { Box } from '@mui/material';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { NEW_ENTITY_ID } from '@/src/utils/routes';

import CarDetailsModal from './components/CarDetailsModal';
import CarsTable from './components/CarsTable';

export default function CarListPage() {
  const { id: idParam } = useParams();
  const navigate = useNavigate();

  const [searchParams] = useSearchParams();
  const clientIdParam = searchParams.get('clientId');
  const initialClientId = clientIdParam ? Number(clientIdParam) : undefined;

  const modalOpen = !!idParam;
  const selectedId =
    idParam && idParam !== NEW_ENTITY_ID ? Number(idParam) : undefined;

  const handleOpen = (carId: number) => navigate(`/cars/${carId}`);
  const handleCreate = () => navigate(`/cars/${NEW_ENTITY_ID}`);
  // replaces the new car in the history, so going back does not open an empty form
  const handleCreated = (carId: number) =>
    navigate(`/cars/${carId}`, { replace: true });
  const handleClose = () => navigate('/cars', { replace: true });

  return (
    <Box>
      <CarsTable handleEditCar={handleOpen} handleCreateCar={handleCreate} />
      <CarDetailsModal
        selectedCarId={selectedId}
        isOpen={modalOpen}
        onClose={handleClose}
        onCreated={handleCreated}
        initialClientId={initialClientId}
      />
    </Box>
  );
}

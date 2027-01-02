import {
  Add as AddIcon,
  DirectionsCar as CarIcon,
  Delete as DeleteIcon,
  Link as LinkIcon,
  OpenInNew as OpenInNewIcon,
} from '@mui/icons-material';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import IfPermitted from '@/src/components/IfPermitted';
import useNotification from '@/src/hooks/notification/useNotification';
import * as apiService from '@/src/services/backend-service';
import { BackendCar } from '@/src/types/backend-contracts';
import {
  cardHeaderButtonsStyles,
  wrappingCardHeaderStyles,
} from '@/src/utils/cardStyles';
import { NEW_ENTITY_ID } from '@/src/utils/routes';

type CarsCardProps = {
  cars: BackendCar[];
  clientId: number;
  setCarModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
};

export default function CarsCard({
  cars,
  clientId,
  setCarModalOpen,
}: CarsCardProps) {
  const { t } = useTranslation();
  const { showNotification } = useNotification();
  const queryClient = useQueryClient();

  const removeMutation = useMutation({
    mutationFn: (carId: number) =>
      apiService.updateCar(carId, { clientId: null }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['client', clientId] });
    },
    onError: (error: unknown) => {
      showNotification({
        level: 'error',
        message:
          error instanceof Error ? error.message : t('common.unknownError'),
      });
    },
  });

  return (
    <Card elevation={2}>
      <CardHeader
        title={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <CarIcon />
            <Typography variant="h6" component="h3" sx={{ fontWeight: 500 }}>
              {t('clients.cars.title')}
            </Typography>
          </Box>
        }
        action={
          <IfPermitted permission="data:edit">
            <Box sx={cardHeaderButtonsStyles}>
              <Button
                variant="contained"
                color="secondary"
                startIcon={<LinkIcon />}
                size="small"
                onClick={() => setCarModalOpen(true)}
              >
                {t('clients.cars.assign')}
              </Button>
              {/* in a new tab like the other links, so unsaved changes in this dialog are kept */}
              <Button
                component="a"
                href={`/cars/${NEW_ENTITY_ID}?clientId=${clientId}`}
                target="_blank"
                rel="noopener noreferrer"
                variant="contained"
                color="secondary"
                startIcon={<AddIcon />}
                size="small"
                data-testid="button-cars-card-create"
              >
                {t('cars.create')}
              </Button>
            </Box>
          </IfPermitted>
        }
        sx={wrappingCardHeaderStyles}
      />
      <CardContent sx={{ pt: 0 }}>
        {cars.length === 0 ? (
          <Box sx={{ textAlign: 'center', py: 4 }}>
            <CarIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 2 }} />
            <Typography
              variant="body2"
              sx={{
                color: 'text.secondary',
              }}
            >
              {t('clients.cars.none')}
            </Typography>
            <Typography
              variant="caption"
              sx={{
                color: 'text.disabled',
              }}
            >
              {t('clients.cars.noneHint', {
                button: t('clients.cars.assign'),
              })}
            </Typography>
          </Box>
        ) : (
          <List dense>
            {cars.map((car) => (
              <ListItem
                key={car.id}
                divider
                secondaryAction={
                  <IfPermitted permission="data:edit">
                    <IconButton
                      edge="end"
                      size="small"
                      onClick={() => removeMutation.mutate(car.id)}
                      color="error"
                      disabled={removeMutation.isPending}
                    >
                      {removeMutation.isPending ? (
                        <CircularProgress size={16} />
                      ) : (
                        <DeleteIcon fontSize="small" />
                      )}
                    </IconButton>
                  </IfPermitted>
                }
              >
                <ListItemText
                  primary={
                    <Box
                      component="span"
                      sx={{ display: 'inline-flex', alignItems: 'center' }}
                    >
                      {car.manufacturer} {car.model}
                      <Tooltip title={t('common.openInNewTab')}>
                        <IconButton
                          component="a"
                          href={`/cars/${car.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          size="small"
                          sx={{ p: 0.25, ml: 0.5, color: 'action.active' }}
                        >
                          <OpenInNewIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  }
                  secondary={
                    <Box>
                      <Typography
                        variant="caption"
                        sx={{
                          display: 'block',
                        }}
                      >
                        {t('cars.licensePlate')}: {car.licensePlate}
                      </Typography>
                      {car.firstRegistration && (
                        <Typography
                          variant="caption"
                          sx={{
                            display: 'block',
                          }}
                        >
                          {t('cars.firstRegistration')}: {car.firstRegistration}
                        </Typography>
                      )}
                    </Box>
                  }
                />
              </ListItem>
            ))}
          </List>
        )}
      </CardContent>
    </Card>
  );
}

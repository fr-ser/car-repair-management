import {
  Close as CloseIcon,
  Person as PersonIcon,
  Save as SaveIcon,
} from '@mui/icons-material';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import React from 'react';
import { useTranslation } from 'react-i18next';

import DecimalInput from '@/src/components/DecimalTextField';
import DraftBanner from '@/src/components/DraftBanner';
import DuplicateWarning from '@/src/components/DuplicateWarning';
import FormDatePicker from '@/src/components/FormDatePicker';
import FormTextField from '@/src/components/FormTextField';
import IfPermitted from '@/src/components/IfPermitted';
import SectionTitle from '@/src/components/SectionTitle';
import useNotification from '@/src/hooks/notification/useNotification';
import useConfirmDiscard from '@/src/hooks/useConfirmDiscard';
import useDuplicates from '@/src/hooks/useDuplicates';
import useIsSmallScreen from '@/src/hooks/useIsSmallScreen';
import useNewEntityDraft from '@/src/hooks/useNewEntityDraft';
import useSaveEntity from '@/src/hooks/useSaveEntity';
import { useCarForm } from '@/src/pages/cars/useCarForm.hook';
import OrdersCard from '@/src/pages/clients/components/OrdersCard';
import * as apiService from '@/src/services/backend-service';
import { clientListLabel } from '@/src/utils/clients';

import OwnerCard from './OwnerCard';

type CarDetailsPageProps = {
  selectedCarId?: number;
  isOpen: boolean;
  onClose: () => void;
  /** Must select the created car */
  onCreated: (id: number) => void;
  /** Owner that a new car starts with */
  initialClientId?: number;
};

export default function CarDetailsModal({
  selectedCarId,
  isOpen,
  onClose,
  onCreated,
  initialClientId,
}: CarDetailsPageProps) {
  const { t } = useTranslation();
  const isSmallScreen = useIsSmallScreen();
  const { showNotification } = useNotification();

  const { data: selectedCar, isLoading: isCarLoading } = useQuery({
    queryKey: ['car', selectedCarId],
    queryFn: () => apiService.fetchCar(selectedCarId!),
    enabled: !!selectedCarId && isOpen,
  });

  const {
    formData,
    setFormData,
    hasChanges,
    markAsSaved,
    reloadForm,
    onFormInputChange,
    getPayload,
  } = useCarForm(selectedCar);

  const draft = useNewEntityDraft({
    entity: 'car',
    isNew: isOpen && selectedCarId == undefined,
    formData,
    setFormData,
    hasContent: hasChanges,
    label: String(formData.licensePlate.value ?? ''),
  });

  const queryClient = useQueryClient();

  const { save, isSaving, leave } = useSaveEntity({
    selectedId: selectedCarId,
    isOpen,
    create: async () => {
      const car = await apiService.createCar(getPayload());
      draft.removeOwnDraft();
      return car;
    },
    update: (id) => apiService.updateCar(id, getPayload()),
    onSaved: (id, isNew) => {
      markAsSaved();
      showNotification({
        level: 'success',
        message: isNew ? t('cars.created') : t('cars.updated'),
      });
      queryClient.invalidateQueries({ queryKey: ['cars'] });
      queryClient.invalidateQueries({ queryKey: ['car', id] });
      if (formData.clientId.value != null) {
        queryClient.invalidateQueries({
          queryKey: ['client', formData.clientId.value],
        });
      }
    },
    onCreated: (car) => queryClient.setQueryData(['car', car.id], car),
    onSelectCreated: onCreated,
  });

  const duplicates = useDuplicates(
    'car',
    apiService.fetchCarDuplicates,
    {
      licensePlate: String(formData.licensePlate.value ?? ''),
      vin: String(formData.vin.value ?? ''),
    },
    isOpen && selectedCarId == undefined && !isSaving,
  );

  const onCleanAndClose = () => {
    leave();
    // while saving, the draft is kept in case that fails
    if (!isSaving) draft.removeOwnDraft();
    reloadForm();
    onClose();
  };

  const requestClose = useConfirmDiscard({
    hasUnsavedChanges: isOpen && hasChanges && !isSaving,
    onClose: onCleanAndClose,
  });

  // also when the dialog opens and closes, as the back button closes it without a reset
  React.useEffect(() => {
    reloadForm(selectedCar, initialClientId);
  }, [selectedCar, reloadForm, initialClientId, isOpen]);

  return (
    <Dialog
      open={isOpen}
      onClose={requestClose}
      maxWidth="xl"
      fullWidth
      // on phones the dialog's margins and rounded corners would only take space from the form
      fullScreen={isSmallScreen}
    >
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <PersonIcon />
          {t('cars.dialogTitle')}
          <IconButton
            onClick={requestClose}
            sx={{ ml: 'auto' }}
            aria-label={t('common.close')}
          >
            <CloseIcon />
          </IconButton>
        </Box>
      </DialogTitle>
      <DialogContent>
        <DraftBanner
          draft={draft.olderDraft}
          onContinue={draft.continueOlderDraft}
          onDiscard={draft.discardOlderDraft}
        />
        {isCarLoading && selectedCarId ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
            <CircularProgress />
          </Box>
        ) : (
          <Grid
            container
            spacing={4}
            sx={{
              pt: 1,
            }}
          >
            <Grid size={{ xs: 12, lg: 8 }}>
              <Card elevation={2}>
                <CardContent sx={{ pt: 0 }}>
                  <Box>
                    <SectionTitle>{t('cars.sections.general')}</SectionTitle>
                    <Grid container spacing={3}>
                      <Grid size={{ xs: 12, md: 3 }}>
                        <FormTextField
                          label={t('cars.licensePlate')}
                          field={formData.licensePlate}
                          onChange={(value) =>
                            onFormInputChange('licensePlate', value)
                          }
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 3 }}>
                        <FormTextField
                          label={t('cars.manufacturer')}
                          field={formData.manufacturer}
                          onChange={(value) =>
                            onFormInputChange('manufacturer', value)
                          }
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 3 }}>
                        <FormTextField
                          label={t('cars.model')}
                          field={formData.model}
                          onChange={(value) =>
                            onFormInputChange('model', value)
                          }
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 3 }}>
                        <FormDatePicker
                          label={t('cars.firstRegistration')}
                          field={formData.firstRegistration}
                          onChange={(value) =>
                            onFormInputChange('firstRegistration', value)
                          }
                        />
                      </Grid>
                    </Grid>
                  </Box>
                  <Divider sx={{ mt: 2, mb: 1 }} />
                  <Box>
                    <SectionTitle>{t('cars.sections.technical')}</SectionTitle>
                    <Grid container spacing={3}>
                      <Grid size={{ xs: 12, md: 4 }}>
                        <FormTextField
                          label={t('cars.engineCapacity')}
                          field={formData.engineCapacity}
                          onChange={(value) =>
                            onFormInputChange('engineCapacity', value)
                          }
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 4 }}>
                        <FormTextField
                          label={t('cars.enginePower')}
                          field={formData.enginePower}
                          onChange={(value) =>
                            onFormInputChange('enginePower', value)
                          }
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 4 }}>
                        <FormTextField
                          label={t('cars.fuelType')}
                          field={formData.fuelType}
                          onChange={(value) =>
                            onFormInputChange('fuelType', value)
                          }
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 4 }}>
                        <FormTextField
                          id="tires"
                          label={t('cars.tires')}
                          placeholder="265/60 R18 110H"
                          field={formData.tires}
                          onChange={(value) =>
                            onFormInputChange('tires', value)
                          }
                        />
                      </Grid>
                    </Grid>
                  </Box>
                  <Divider sx={{ mt: 2, mb: 1 }} />
                  <Box>
                    <SectionTitle>{t('cars.sections.other')}</SectionTitle>
                    <Grid container spacing={3}>
                      <Grid size={{ xs: 12, md: 4 }}>
                        <FormTextField
                          label={t('cars.vin')}
                          field={formData.vin}
                          onChange={(value) => onFormInputChange('vin', value)}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 2 }}>
                        <FormTextField
                          label={t('cars.documentField2')}
                          field={formData.documentField2}
                          onChange={(value) =>
                            onFormInputChange('documentField2', value)
                          }
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 2 }}>
                        <FormTextField
                          label={t('cars.documentField3')}
                          field={formData.documentField3}
                          onChange={(value) =>
                            onFormInputChange('documentField3', value)
                          }
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 4 }}>
                        <FormTextField
                          label={t('cars.color')}
                          field={formData.color}
                          onChange={(value) =>
                            onFormInputChange('color', value)
                          }
                        />
                      </Grid>
                    </Grid>
                  </Box>
                  <Divider sx={{ mt: 2, mb: 1 }} />
                  <Box>
                    <SectionTitle>{t('cars.sections.timingBelt')}</SectionTitle>
                    <Grid container spacing={3}>
                      <Grid size={{ xs: 12, md: 6 }}>
                        <DecimalInput
                          id="timingBeltKm"
                          label={t('cars.timingBeltKm')}
                          value={formData.timingBeltKm.value}
                          onChange={(value) =>
                            onFormInputChange('timingBeltKm', value)
                          }
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 6 }}>
                        <FormDatePicker
                          label={t('cars.timingBeltDate')}
                          field={formData.timingBeltDate}
                          onChange={(value) =>
                            onFormInputChange('timingBeltDate', value)
                          }
                        />
                      </Grid>
                    </Grid>
                  </Box>
                  <Divider sx={{ mt: 2, mb: 1 }} />
                  <Box>
                    <SectionTitle>{t('cars.sections.oilChange')}</SectionTitle>
                    <Grid container spacing={3}>
                      <Grid size={{ xs: 12, md: 6 }}>
                        <DecimalInput
                          id="oilChangeKm"
                          label={t('cars.oilChangeKm')}
                          value={formData.oilChangeKm.value}
                          onChange={(value) =>
                            onFormInputChange('oilChangeKm', value)
                          }
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 6 }}>
                        <FormDatePicker
                          label={t('cars.oilChangeDate')}
                          field={formData.oilChangeDate}
                          onChange={(value) =>
                            onFormInputChange('oilChangeDate', value)
                          }
                        />
                      </Grid>
                    </Grid>
                  </Box>
                  <Divider sx={{ mt: 2, mb: 1 }} />
                  <Box>
                    <SectionTitle>{t('cars.sections.inspection')}</SectionTitle>
                    <Grid container spacing={3}>
                      <Grid size={{ xs: 12, md: 6 }}>
                        <FormDatePicker
                          label={t('cars.inspectionDate')}
                          field={formData.inspectionDate}
                          onChange={(value) =>
                            onFormInputChange('inspectionDate', value)
                          }
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 6 }}>
                        <FormTextField
                          label={t('cars.comment')}
                          multiline
                          rows={3}
                          field={formData.comment}
                          onChange={(value) =>
                            onFormInputChange('comment', value)
                          }
                        />
                      </Grid>
                    </Grid>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, lg: 4 }}>
              <Stack spacing={2}>
                <OwnerCard
                  clientId={formData.clientId.value}
                  onFormInputChange={onFormInputChange}
                />
                {selectedCarId && (
                  <OrdersCard
                    carId={selectedCarId}
                    ownerId={selectedCar?.clientId}
                  />
                )}
              </Stack>
            </Grid>
          </Grid>
        )}
      </DialogContent>
      <DuplicateWarning
        message={t('cars.duplicates')}
        duplicates={duplicates.map((car) => ({
          href: `/cars/${car.id}`,
          label: [
            car.carNumber,
            car.licensePlate,
            `${car.manufacturer} ${car.model}`,
            car.client && clientListLabel(car.client),
          ]
            .filter(Boolean)
            .join(', '),
        }))}
      />
      <DialogActions>
        <Button onClick={requestClose}>{t('common.cancel')}</Button>
        <IfPermitted permission="data:edit">
          <Button
            variant="contained"
            startIcon={isSaving ? <CircularProgress size={24} /> : <SaveIcon />}
            size="large"
            onClick={save}
            disabled={isCarLoading}
            sx={{ flex: { xs: 1, sm: 'none' } }}
            data-testid="button-car-save"
          >
            {t('cars.save')}
          </Button>
        </IfPermitted>
      </DialogActions>
    </Dialog>
  );
}

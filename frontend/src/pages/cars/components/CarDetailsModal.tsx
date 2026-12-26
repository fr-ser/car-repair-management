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
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import React from 'react';
import { useTranslation } from 'react-i18next';

import DecimalInput from '@/src/components/DecimalTextField';
import DraftBanner from '@/src/components/DraftBanner';
import useNotification from '@/src/hooks/notification/useNotification';
import useConfirmDiscard from '@/src/hooks/useConfirmDiscard';
import useIsSmallScreen from '@/src/hooks/useIsSmallScreen';
import useNewEntityDraft from '@/src/hooks/useNewEntityDraft';
import useSaveEntity from '@/src/hooks/useSaveEntity';
import { useCarForm } from '@/src/pages/cars/useCarForm.hook';
import OrdersCard from '@/src/pages/clients/components/OrdersCard';
import * as apiService from '@/src/services/backend-service';
import { MAX_DATE, MIN_DATE } from '@/src/utils/dates';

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
                    <Typography
                      variant="overline"
                      sx={{
                        color: 'text.secondary',
                        fontWeight: 600,
                        display: 'block',
                      }}
                    >
                      {t('cars.sections.general')}
                    </Typography>
                    <Grid container spacing={3}>
                      <Grid size={{ xs: 12, md: 3 }}>
                        <TextField
                          fullWidth
                          label={t('cars.licensePlate')}
                          required={!!formData.licensePlate.required}
                          value={formData.licensePlate.value}
                          onChange={(e) =>
                            onFormInputChange('licensePlate', e.target.value)
                          }
                          error={!!formData.licensePlate.errorMessage}
                          helperText={formData.licensePlate.errorMessage}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 3 }}>
                        <TextField
                          fullWidth
                          label={t('cars.manufacturer')}
                          required={!!formData.manufacturer.required}
                          value={formData.manufacturer.value}
                          onChange={(e) =>
                            onFormInputChange('manufacturer', e.target.value)
                          }
                          error={!!formData.manufacturer.errorMessage}
                          helperText={formData.manufacturer.errorMessage}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 3 }}>
                        <TextField
                          fullWidth
                          label={t('cars.model')}
                          required={!!formData.model.required}
                          value={formData.model.value}
                          onChange={(e) =>
                            onFormInputChange('model', e.target.value)
                          }
                          error={!!formData.model.errorMessage}
                          helperText={formData.model.errorMessage}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 3 }}>
                        <DatePicker
                          minDate={MIN_DATE}
                          maxDate={MAX_DATE}
                          label={t('cars.firstRegistration')}
                          value={formData.firstRegistration.value}
                          onChange={(newValue) =>
                            onFormInputChange(
                              'firstRegistration',
                              newValue?.toDate() || null,
                            )
                          }
                          slotProps={{ textField: { fullWidth: true } }}
                        />
                      </Grid>
                    </Grid>
                  </Box>
                  <Divider sx={{ mt: 2, mb: 1 }} />
                  <Box>
                    <Typography
                      variant="overline"
                      sx={{
                        color: 'text.secondary',
                        fontWeight: 600,
                        display: 'block',
                      }}
                    >
                      {t('cars.sections.technical')}
                    </Typography>
                    <Grid container spacing={3}>
                      <Grid size={{ xs: 12, md: 4 }}>
                        <TextField
                          fullWidth
                          label={t('cars.engineCapacity')}
                          required={!!formData.engineCapacity.required}
                          value={formData.engineCapacity.value}
                          onChange={(e) =>
                            onFormInputChange('engineCapacity', e.target.value)
                          }
                          error={!!formData.engineCapacity.errorMessage}
                          helperText={formData.engineCapacity.errorMessage}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 4 }}>
                        <TextField
                          fullWidth
                          label={t('cars.enginePower')}
                          required={!!formData.enginePower.required}
                          value={formData.enginePower.value}
                          onChange={(e) =>
                            onFormInputChange('enginePower', e.target.value)
                          }
                          error={!!formData.enginePower.errorMessage}
                          helperText={formData.enginePower.errorMessage}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 4 }}>
                        <TextField
                          fullWidth
                          label={t('cars.fuelType')}
                          required={!!formData.fuelType.required}
                          value={formData.fuelType.value}
                          onChange={(e) =>
                            onFormInputChange('fuelType', e.target.value)
                          }
                          error={!!formData.fuelType.errorMessage}
                          helperText={formData.fuelType.errorMessage}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 4 }}>
                        <TextField
                          fullWidth
                          id="tires"
                          label={t('cars.tires')}
                          placeholder="265/60 R18 110H"
                          value={formData.tires.value}
                          onChange={(e) =>
                            onFormInputChange('tires', e.target.value)
                          }
                          error={!!formData.tires.errorMessage}
                          helperText={formData.tires.errorMessage}
                        />
                      </Grid>
                    </Grid>
                  </Box>
                  <Divider sx={{ mt: 2, mb: 1 }} />
                  <Box>
                    <Typography
                      variant="overline"
                      sx={{
                        color: 'text.secondary',
                        fontWeight: 600,
                        display: 'block',
                      }}
                    >
                      {t('cars.sections.other')}
                    </Typography>
                    <Grid container spacing={3}>
                      <Grid size={{ xs: 12, md: 4 }}>
                        <TextField
                          fullWidth
                          label={t('cars.vin')}
                          required={!!formData.vin.required}
                          value={formData.vin.value}
                          onChange={(e) =>
                            onFormInputChange('vin', e.target.value)
                          }
                          error={!!formData.vin.errorMessage}
                          helperText={formData.vin.errorMessage}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 2 }}>
                        <TextField
                          fullWidth
                          label={t('cars.documentField2')}
                          required={!!formData.documentField2.required}
                          value={formData.documentField2.value}
                          onChange={(e) =>
                            onFormInputChange('documentField2', e.target.value)
                          }
                          error={!!formData.documentField2.errorMessage}
                          helperText={formData.documentField2.errorMessage}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 2 }}>
                        <TextField
                          fullWidth
                          label={t('cars.documentField3')}
                          required={!!formData.documentField3.required}
                          value={formData.documentField3.value}
                          onChange={(e) =>
                            onFormInputChange('documentField3', e.target.value)
                          }
                          error={!!formData.documentField3.errorMessage}
                          helperText={formData.documentField3.errorMessage}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 4 }}>
                        <TextField
                          fullWidth
                          label={t('cars.color')}
                          required={!!formData.color.required}
                          value={formData.color.value}
                          onChange={(e) =>
                            onFormInputChange('color', e.target.value)
                          }
                          error={!!formData.color.errorMessage}
                          helperText={formData.color.errorMessage}
                        />
                      </Grid>
                    </Grid>
                  </Box>
                  <Divider sx={{ mt: 2, mb: 1 }} />
                  <Box>
                    <Typography
                      variant="overline"
                      sx={{
                        color: 'text.secondary',
                        fontWeight: 600,
                        display: 'block',
                      }}
                    >
                      {t('cars.sections.timingBelt')}
                    </Typography>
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
                        <DatePicker
                          minDate={MIN_DATE}
                          maxDate={MAX_DATE}
                          label={t('cars.timingBeltDate')}
                          value={formData.timingBeltDate.value}
                          onChange={(newValue) =>
                            onFormInputChange(
                              'timingBeltDate',
                              newValue?.toDate() || null,
                            )
                          }
                          slotProps={{ textField: { fullWidth: true } }}
                        />
                      </Grid>
                    </Grid>
                  </Box>
                  <Divider sx={{ mt: 2, mb: 1 }} />
                  <Box>
                    <Typography
                      variant="overline"
                      sx={{
                        color: 'text.secondary',
                        fontWeight: 600,
                        display: 'block',
                      }}
                    >
                      {t('cars.sections.oilChange')}
                    </Typography>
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
                        <DatePicker
                          minDate={MIN_DATE}
                          maxDate={MAX_DATE}
                          label={t('cars.oilChangeDate')}
                          value={formData.oilChangeDate.value}
                          onChange={(newValue) =>
                            onFormInputChange(
                              'oilChangeDate',
                              newValue?.toDate() || null,
                            )
                          }
                          slotProps={{ textField: { fullWidth: true } }}
                        />
                      </Grid>
                    </Grid>
                  </Box>
                  <Divider sx={{ mt: 2, mb: 1 }} />
                  <Box>
                    <Typography
                      variant="overline"
                      sx={{
                        color: 'text.secondary',
                        fontWeight: 600,
                        display: 'block',
                      }}
                    >
                      {t('cars.sections.inspection')}
                    </Typography>
                    <Grid container spacing={3}>
                      <Grid size={{ xs: 12, md: 6 }}>
                        <DatePicker
                          minDate={MIN_DATE}
                          maxDate={MAX_DATE}
                          label={t('cars.inspectionDate')}
                          value={formData.inspectionDate.value}
                          onChange={(newValue) =>
                            onFormInputChange(
                              'inspectionDate',
                              newValue?.toDate() || null,
                            )
                          }
                          slotProps={{ textField: { fullWidth: true } }}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 6 }}>
                        <TextField
                          fullWidth
                          label={t('cars.comment')}
                          multiline
                          rows={3}
                          required={!!formData.comment.required}
                          value={formData.comment.value}
                          onChange={(e) =>
                            onFormInputChange('comment', e.target.value)
                          }
                          error={!!formData.comment.errorMessage}
                          helperText={formData.comment.errorMessage}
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
      <DialogActions>
        <Button onClick={requestClose}>{t('common.cancel')}</Button>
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
      </DialogActions>
    </Dialog>
  );
}

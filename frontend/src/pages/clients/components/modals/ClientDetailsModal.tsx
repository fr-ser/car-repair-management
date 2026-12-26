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
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import DraftBanner from '@/src/components/DraftBanner';
import useNotification from '@/src/hooks/notification/useNotification';
import useConfirmDiscard from '@/src/hooks/useConfirmDiscard';
import useIsSmallScreen from '@/src/hooks/useIsSmallScreen';
import useNewEntityDraft from '@/src/hooks/useNewEntityDraft';
import useSaveEntity from '@/src/hooks/useSaveEntity';
import CarsCard from '@/src/pages/clients/components/CarsCard';
import OrdersCard from '@/src/pages/clients/components/OrdersCard';
import AddCarsModal from '@/src/pages/clients/components/modals/AddCarsModal';
import { useClientForm } from '@/src/pages/clients/useClientForm.hook';
import * as apiService from '@/src/services/backend-service';
import { clientDisplayName } from '@/src/utils/clients';
import { MAX_DATE, MIN_DATE } from '@/src/utils/dates';

type ClientDetailsPageProps = {
  selectedClientId?: number;
  isOpen: boolean;
  onClose: () => void;
  /** Must select the created client */
  onCreated: (id: number) => void;
};

export default function ClientDetailsModal({
  selectedClientId,
  isOpen,
  onClose,
  onCreated,
}: ClientDetailsPageProps) {
  const { t } = useTranslation();
  const isSmallScreen = useIsSmallScreen();
  const { showNotification } = useNotification();

  const { data: selectedClient, isLoading: isClientLoading } = useQuery({
    queryKey: ['client', selectedClientId],
    queryFn: () => apiService.fetchClient(selectedClientId!),
    enabled: !!selectedClientId && isOpen,
  });

  const {
    formData,
    setFormData,
    hasChanges,
    markAsSaved,
    reloadForm,
    onFormInputChange,
    getPayload,
  } = useClientForm(selectedClient);

  const [carDialogOpen, setCarDialogOpen] = useState(false);

  const draft = useNewEntityDraft({
    entity: 'client',
    isNew: isOpen && selectedClientId == undefined,
    formData,
    setFormData,
    hasContent: hasChanges,
    label: clientDisplayName({
      firstName: formData.firstName.value as string,
      lastName: formData.lastName.value as string,
      company: formData.company.value as string,
    }),
  });

  const queryClient = useQueryClient();

  const { save, isSaving, leave } = useSaveEntity({
    selectedId: selectedClientId,
    isOpen,
    create: async () => {
      const client = await apiService.createClient(getPayload());
      draft.removeOwnDraft();
      return client;
    },
    update: (id) => apiService.updateClient(id, getPayload()),
    onSaved: (id, isNew) => {
      markAsSaved();
      showNotification({
        level: 'success',
        message: isNew ? t('clients.created') : t('clients.updated'),
      });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['client', id] });
    },
    onCreated: (client) =>
      queryClient.setQueryData(['client', client.id], { ...client, cars: [] }),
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
    reloadForm(selectedClient);
  }, [selectedClient, reloadForm, isOpen]);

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
          {t('clients.dialogTitle')}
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
        {isClientLoading && selectedClientId ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
            <CircularProgress />
          </Box>
        ) : (
          <>
            <Grid
              container
              spacing={4}
              sx={{
                pt: 1,
              }}
            >
              {/* Customer Information Card */}
              <Grid size={{ xs: 12, lg: 8 }}>
                <Card elevation={2}>
                  <CardContent sx={{ pt: 0 }}>
                    {/* Personal Information Section */}
                    <Box>
                      <Typography
                        variant="overline"
                        sx={{
                          color: 'text.secondary',
                          fontWeight: 600,
                          display: 'block',
                        }}
                      >
                        {t('clients.sections.personal')}
                      </Typography>
                      <Grid container spacing={3}>
                        <Grid size={{ xs: 12, md: 4 }}>
                          <TextField
                            fullWidth
                            label={t('clients.firstName')}
                            value={formData.firstName.value}
                            onChange={(e) =>
                              onFormInputChange('firstName', e.target.value)
                            }
                            error={!!formData.firstName.errorMessage}
                            helperText={formData.firstName.errorMessage}
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 4 }}>
                          <TextField
                            fullWidth
                            label={t('clients.lastName')}
                            value={formData.lastName.value}
                            onChange={(e) =>
                              onFormInputChange('lastName', e.target.value)
                            }
                            error={!!formData.lastName.errorMessage}
                            helperText={formData.lastName.errorMessage}
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 4 }}>
                          <TextField
                            fullWidth
                            label={t('clients.company')}
                            value={formData.company.value}
                            onChange={(e) =>
                              onFormInputChange('company', e.target.value)
                            }
                            error={!!formData.company.errorMessage}
                            helperText={formData.company.errorMessage}
                          />
                        </Grid>
                      </Grid>
                    </Box>

                    <Divider sx={{ mt: 2, mb: 1 }} />

                    {/* Address Section */}
                    <Box>
                      <Typography
                        variant="overline"
                        sx={{
                          color: 'text.secondary',
                          fontWeight: 600,
                          display: 'block',
                        }}
                      >
                        {t('clients.sections.address')}
                      </Typography>
                      <Grid container spacing={3}>
                        <Grid size={{ xs: 12, md: 4 }}>
                          <TextField
                            fullWidth
                            label={t('clients.street')}
                            value={formData.street.value}
                            onChange={(e) =>
                              onFormInputChange('street', e.target.value)
                            }
                            error={!!formData.street.errorMessage}
                            helperText={formData.street.errorMessage}
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 4 }}>
                          <TextField
                            fullWidth
                            label={t('clients.postalCode')}
                            value={formData.postalCode.value}
                            onChange={(e) =>
                              onFormInputChange('postalCode', e.target.value)
                            }
                            error={!!formData.postalCode.errorMessage}
                            helperText={formData.postalCode.errorMessage}
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 4 }}>
                          <TextField
                            fullWidth
                            label={t('clients.city')}
                            value={formData.city.value}
                            onChange={(e) =>
                              onFormInputChange('city', e.target.value)
                            }
                            error={!!formData.city.errorMessage}
                            helperText={formData.city.errorMessage}
                          />
                        </Grid>
                      </Grid>
                    </Box>

                    <Divider sx={{ mt: 2, mb: 1 }} />

                    {/* Contact Information Section */}
                    <Box>
                      <Typography
                        variant="overline"
                        sx={{
                          color: 'text.secondary',
                          fontWeight: 600,
                          display: 'block',
                        }}
                      >
                        {t('clients.sections.contact')}
                      </Typography>
                      <Grid container spacing={3}>
                        <Grid size={{ xs: 12, md: 4 }}>
                          <TextField
                            fullWidth
                            label={t('clients.landline')}
                            value={formData.landline.value}
                            onChange={(e) =>
                              onFormInputChange('landline', e.target.value)
                            }
                            error={!!formData.landline.errorMessage}
                            helperText={formData.landline.errorMessage}
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 4 }}>
                          <TextField
                            fullWidth
                            label={t('clients.phoneNumber')}
                            value={formData.phoneNumber.value}
                            onChange={(e) =>
                              onFormInputChange('phoneNumber', e.target.value)
                            }
                            error={!!formData.phoneNumber.errorMessage}
                            helperText={formData.phoneNumber.errorMessage}
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 4 }}>
                          <TextField
                            fullWidth
                            label={t('clients.email')}
                            type="email"
                            value={formData.email.value}
                            onChange={(e) =>
                              onFormInputChange('email', e.target.value)
                            }
                            error={!!formData.email.errorMessage}
                            helperText={formData.email.errorMessage}
                          />
                        </Grid>
                      </Grid>
                    </Box>

                    <Divider sx={{ mt: 2, mb: 1 }} />

                    {/* Additional Information Section */}
                    <Box>
                      <Typography
                        variant="overline"
                        sx={{
                          color: 'text.secondary',
                          fontWeight: 600,
                          display: 'block',
                        }}
                      >
                        {t('clients.sections.additional')}
                      </Typography>
                      <Grid container spacing={3}>
                        <Grid size={{ xs: 12, md: 6 }}>
                          <DatePicker
                            minDate={MIN_DATE}
                            maxDate={MAX_DATE}
                            label={t('clients.birthday')}
                            value={formData.birthday.value}
                            onChange={(newValue) =>
                              onFormInputChange(
                                'birthday',
                                newValue?.toDate() || null,
                              )
                            }
                            slotProps={{ textField: { fullWidth: true } }}
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 6 }}>
                          <TextField
                            fullWidth={true}
                            label={t('clients.comment')}
                            multiline
                            rows={3}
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

              {selectedClientId && (
                <Grid size={{ xs: 12, lg: 4 }}>
                  <Stack spacing={2}>
                    <CarsCard
                      cars={selectedClient?.cars ?? []}
                      clientId={selectedClientId}
                      setCarModalOpen={setCarDialogOpen}
                    />
                    <OrdersCard clientId={selectedClientId} />
                  </Stack>
                </Grid>
              )}
            </Grid>
            {selectedClientId && (
              <AddCarsModal
                isOpen={carDialogOpen}
                onClose={() => setCarDialogOpen(false)}
                clientId={selectedClientId}
              />
            )}
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={requestClose}>{t('common.cancel')}</Button>
        <Button
          variant="contained"
          startIcon={isSaving ? <CircularProgress size={24} /> : <SaveIcon />}
          size="large"
          onClick={save}
          disabled={isClientLoading}
          sx={{ flex: { xs: 1, sm: 'none' } }}
          data-testid="button-client-save"
        >
          {t('clients.save')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

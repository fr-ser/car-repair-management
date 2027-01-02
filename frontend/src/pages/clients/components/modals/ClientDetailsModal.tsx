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
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import DraftBanner from '@/src/components/DraftBanner';
import DuplicateWarning from '@/src/components/DuplicateWarning';
import FormTextField from '@/src/components/FormTextField';
import IfPermitted from '@/src/components/IfPermitted';
import SectionTitle from '@/src/components/SectionTitle';
import useNotification from '@/src/hooks/notification/useNotification';
import useConfirmDiscard from '@/src/hooks/useConfirmDiscard';
import useDuplicates from '@/src/hooks/useDuplicates';
import useIsSmallScreen from '@/src/hooks/useIsSmallScreen';
import useNewEntityDraft from '@/src/hooks/useNewEntityDraft';
import useSaveEntity from '@/src/hooks/useSaveEntity';
import CarsCard from '@/src/pages/clients/components/CarsCard';
import OrdersCard from '@/src/pages/clients/components/OrdersCard';
import AddCarsModal from '@/src/pages/clients/components/modals/AddCarsModal';
import { useClientForm } from '@/src/pages/clients/useClientForm.hook';
import * as apiService from '@/src/services/backend-service';
import { clientDisplayName, clientListLabel } from '@/src/utils/clients';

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
      firstName: formData.firstName.value,
      lastName: formData.lastName.value,
      company: formData.company.value,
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

  const duplicates = useDuplicates(
    'client',
    apiService.fetchClientDuplicates,
    {
      firstName: formData.firstName.value,
      lastName: formData.lastName.value,
      company: formData.company.value,
    },
    isOpen && selectedClientId == undefined && !isSaving,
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
                      <SectionTitle>
                        {t('clients.sections.personal')}
                      </SectionTitle>
                      <Grid container spacing={3}>
                        <Grid size={{ xs: 12, md: 4 }}>
                          <FormTextField
                            label={t('clients.firstName')}
                            field={formData.firstName}
                            onChange={(value) =>
                              onFormInputChange('firstName', value)
                            }
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 4 }}>
                          <FormTextField
                            label={t('clients.lastName')}
                            field={formData.lastName}
                            onChange={(value) =>
                              onFormInputChange('lastName', value)
                            }
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 4 }}>
                          <FormTextField
                            label={t('clients.company')}
                            field={formData.company}
                            onChange={(value) =>
                              onFormInputChange('company', value)
                            }
                          />
                        </Grid>
                      </Grid>
                    </Box>

                    <Divider sx={{ mt: 2, mb: 1 }} />

                    {/* Address Section */}
                    <Box>
                      <SectionTitle>
                        {t('clients.sections.address')}
                      </SectionTitle>
                      <Grid container spacing={3}>
                        <Grid size={{ xs: 12, md: 4 }}>
                          <FormTextField
                            label={t('clients.street')}
                            field={formData.street}
                            onChange={(value) =>
                              onFormInputChange('street', value)
                            }
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 4 }}>
                          <FormTextField
                            label={t('clients.postalCode')}
                            field={formData.postalCode}
                            onChange={(value) =>
                              onFormInputChange('postalCode', value)
                            }
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 4 }}>
                          <FormTextField
                            label={t('clients.city')}
                            field={formData.city}
                            onChange={(value) =>
                              onFormInputChange('city', value)
                            }
                          />
                        </Grid>
                      </Grid>
                    </Box>

                    <Divider sx={{ mt: 2, mb: 1 }} />

                    {/* Contact Information Section */}
                    <Box>
                      <SectionTitle>
                        {t('clients.sections.contact')}
                      </SectionTitle>
                      <Grid container spacing={3}>
                        <Grid size={{ xs: 12, md: 4 }}>
                          <FormTextField
                            label={t('clients.landline')}
                            field={formData.landline}
                            onChange={(value) =>
                              onFormInputChange('landline', value)
                            }
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 4 }}>
                          <FormTextField
                            label={t('clients.phoneNumber')}
                            field={formData.phoneNumber}
                            onChange={(value) =>
                              onFormInputChange('phoneNumber', value)
                            }
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 4 }}>
                          <FormTextField
                            label={t('clients.email')}
                            type="email"
                            field={formData.email}
                            onChange={(value) =>
                              onFormInputChange('email', value)
                            }
                          />
                        </Grid>
                      </Grid>
                    </Box>

                    <Divider sx={{ mt: 2, mb: 1 }} />

                    {/* Additional Information Section */}
                    <Box>
                      <SectionTitle>
                        {t('clients.sections.additional')}
                      </SectionTitle>
                      <Grid container spacing={3}>
                        <Grid size={12}>
                          <FormTextField
                            label={t('clients.comment')}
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
      <DuplicateWarning
        message={t('clients.duplicates')}
        duplicates={duplicates.map((client) => ({
          href: `/clients/${client.id}`,
          label: [clientListLabel(client), client.street, client.city]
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
            disabled={isClientLoading}
            sx={{ flex: { xs: 1, sm: 'none' } }}
            data-testid="button-client-save"
          >
            {t('clients.save')}
          </Button>
        </IfPermitted>
      </DialogActions>
    </Dialog>
  );
}

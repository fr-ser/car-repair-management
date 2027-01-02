import {
  Close as CloseIcon,
  Receipt as ReceiptIcon,
  Save as SaveIcon,
} from '@mui/icons-material';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import DecimalTextField from '@/src/components/DecimalTextField';
import DraftBanner from '@/src/components/DraftBanner';
import FormDatePicker from '@/src/components/FormDatePicker';
import FormTextField from '@/src/components/FormTextField';
import IfPermitted from '@/src/components/IfPermitted';
import useNotification from '@/src/hooks/notification/useNotification';
import useConfirmDiscard from '@/src/hooks/useConfirmDiscard';
import useIsSmallScreen from '@/src/hooks/useIsSmallScreen';
import useNewEntityDraft from '@/src/hooks/useNewEntityDraft';
import useSaveEntity from '@/src/hooks/useSaveEntity';
import { useOrderForm } from '@/src/pages/orders/useOrderForm.hook';
import * as apiService from '@/src/services/backend-service';
import { DOCUMENT_TYPE } from '@/src/types/documents';
import { ORDER_STATUS, OrderForm, PAYMENT_METHOD } from '@/src/types/orders';
import { getVatRate, invoiceTotals } from '@/src/utils/helpers';
import { formatNumber } from '@/src/utils/numbers';

import CarAutocomplete from './CarAutocomplete';
import ClientAutocomplete from './ClientAutocomplete';
import OrderDocumentsCard from './OrderDocumentsCard';
import OrderPositionsEditor from './OrderPositionsEditor';
import SectionCard from './SectionCard';

// the document buttons have long labels, which only fit in a row of their own on small screens
const documentButtonSx = { flex: { xs: '1 1 100%', sm: 'none' } } as const;

type OrderDetailsModalProps = {
  selectedOrderId?: number;
  isOpen: boolean;
  onClose: () => void;
  /** Must select the created order */
  onCreated: (id: number) => void;
  /** Car and client that a new order starts with */
  initialCarId?: number;
  initialClientId?: number;
};

/** Whether a draft of the order is worth keeping; a selected car or client alone is entered again quickly */
function hasOrderContent(form: OrderForm) {
  return (
    [form.title, form.description, form.kmStand].some((f) => f.value.trim()) ||
    form.positions.length > 0
  );
}

export default function OrderDetailsModal({
  selectedOrderId,
  isOpen,
  onClose,
  onCreated,
  initialCarId,
  initialClientId,
}: OrderDetailsModalProps) {
  const { t } = useTranslation();
  const isSmallScreen = useIsSmallScreen();
  const { showNotification } = useNotification();
  const navigate = useNavigate();

  const { data: selectedOrder, isLoading: isOrderLoading } = useQuery({
    queryKey: ['order', selectedOrderId],
    queryFn: () => apiService.fetchOrder(selectedOrderId!),
    enabled: !!selectedOrderId && isOpen,
  });
  const { data: documents } = useQuery({
    queryKey: ['documents', 'by-order', selectedOrderId],
    queryFn: () => apiService.fetchDocumentsByOrder(selectedOrderId!),
    enabled: !!selectedOrderId && isOpen,
  });
  const hasInvoice =
    documents?.some(({ type }) => type === DOCUMENT_TYPE.INVOICE) ?? false;
  // Until the order is loaded the form is empty, so the buttons that save it are disabled
  const isOrderPending = isOrderLoading && selectedOrderId != undefined;

  const {
    formData,
    setFormData,
    hasChanges,
    markAsSaved,
    reloadForm,
    prefillCar,
    onFormInputChange,
    addHeading,
    addItem,
    updatePosition,
    movePosition,
    removePosition,
    getPayload,
  } = useOrderForm(selectedOrder);

  const { data: selectedCarData } = useQuery({
    queryKey: ['car', formData.carId.value],
    queryFn: () => apiService.fetchCar(formData.carId.value!),
    enabled: formData.carId.value != null,
  });
  const carClientId = selectedCarData?.clientId ?? null;

  const draft = useNewEntityDraft({
    entity: 'order',
    isNew: isOpen && selectedOrderId == undefined,
    formData,
    setFormData,
    hasContent: hasChanges && hasOrderContent(formData),
    label: formData.title.value,
  });

  const queryClient = useQueryClient();

  const { save, isSaving, leave } = useSaveEntity({
    selectedId: selectedOrderId,
    isOpen,
    create: async () => {
      const order = await apiService.createOrder(getPayload());
      draft.removeOwnDraft();
      return order;
    },
    update: (id) => apiService.updateOrder(id, getPayload()),
    onSaved: (id, isNew) => {
      markAsSaved();
      showNotification({
        level: 'success',
        message: isNew ? t('orders.created') : t('orders.updated'),
      });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['order', id] });
    },
    onCreated: (order) => queryClient.setQueryData(['order', order.id], order),
    onSelectCreated: onCreated,
  });

  const saveAsDocumentMutation = useMutation({
    // The document is created from the stored order, so unsaved changes in the form are saved first
    mutationFn: async (
      type: (typeof DOCUMENT_TYPE)[keyof typeof DOCUMENT_TYPE],
    ) => {
      const payload = getPayload();
      await apiService.updateOrder(selectedOrderId!, payload);
      return apiService.createDocument({
        orderId: selectedOrderId!,
        type,
        documentDate: payload.orderDate,
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['order', selectedOrderId] });
      queryClient.invalidateQueries({
        queryKey: ['documents', 'by-order', selectedOrderId],
      });
    },
    onSuccess: (doc) => {
      showNotification({
        level: 'success',
        message: t('orders.documentCreated'),
      });
      onClose();
      navigate(`/documents/${doc.id}`);
    },
    onError: (error: unknown) => {
      showNotification({
        level: 'error',
        message:
          error instanceof Error ? error.message : t('common.unknownError'),
      });
    },
  });

  const isAnySaving = isSaving || saveAsDocumentMutation.isPending;
  const areDocumentButtonsDisabled = isOrderPending || isAnySaving;

  const onCleanAndClose = () => {
    leave();
    // while saving, the draft is kept in case that fails
    if (!isSaving) draft.removeOwnDraft();
    reloadForm();
    onClose();
  };

  const requestClose = useConfirmDiscard({
    hasUnsavedChanges: isOpen && hasChanges && !isAnySaving,
    onClose: onCleanAndClose,
  });

  // also when the dialog opens and closes, as the back button closes it without a reset
  React.useEffect(() => {
    reloadForm(selectedOrder, {
      carId: initialCarId,
      clientId: initialClientId,
    });
  }, [selectedOrder, reloadForm, initialCarId, initialClientId, isOpen]);

  const { data: clientForAutoFill } = useQuery({
    queryKey: ['client', formData.clientId.value],
    queryFn: () => apiService.fetchClient(formData.clientId.value!),
    enabled: formData.clientId.value != null && formData.carId.value === null,
  });

  React.useEffect(() => {
    if (clientForAutoFill?.cars.length === 1 && formData.carId.value === null) {
      prefillCar(clientForAutoFill.cars[0].id);
    }
  }, [clientForAutoFill, formData.carId.value, prefillCar]);

  const netTotal = formData.positions
    .filter((p) => p.type === 'item')
    .reduce((s, p) => s + (p.netSum ?? 0), 0);
  const vatRate = getVatRate(
    formData.orderDate.value?.format('YYYY-MM-DD') ?? undefined,
  );
  // rounded like on the invoice, so both show the same totals
  const totals = invoiceTotals(netTotal, vatRate);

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
          <ReceiptIcon />
          {t('orders.dialogTitle')}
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
        {isOrderPending ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
            <CircularProgress />
          </Box>
        ) : (
          <Stack spacing={3} sx={{ pt: 1 }}>
            <SectionCard title={t('orders.sections.data')}>
              <Grid container spacing={3}>
                <Grid size={{ xs: 12, md: 6 }}>
                  <FormTextField
                    label={t('orders.orderTitle')}
                    required
                    field={formData.title}
                    onChange={(value) => onFormInputChange('title', value)}
                  />
                </Grid>
                {selectedOrderId != undefined && (
                  <Grid size={{ xs: 12, md: 3 }}>
                    <TextField
                      fullWidth
                      label={t('orders.orderNumber')}
                      value={selectedOrder?.orderNumber ?? ''}
                      slotProps={{ input: { readOnly: true } }}
                    />
                  </Grid>
                )}
                <Grid size={{ xs: 12, md: 3 }}>
                  <FormDatePicker
                    label={t('orders.orderDate')}
                    required
                    field={formData.orderDate}
                    onChange={(value) => onFormInputChange('orderDate', value)}
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 3 }}>
                  <TextField
                    fullWidth
                    select
                    label={t('orders.statusLabel')}
                    value={formData.status.value}
                    onChange={(e) =>
                      onFormInputChange('status', e.target.value)
                    }
                  >
                    {Object.values(ORDER_STATUS).map((status) => (
                      <MenuItem key={status} value={status}>
                        {t(`orders.status.${status}`)}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
              </Grid>
            </SectionCard>
            <SectionCard title={t('orders.sections.info')}>
              <Grid container spacing={3}>
                <Grid size={{ xs: 12, md: 4 }}>
                  <DecimalTextField
                    id="kmStand"
                    label={t('orders.kmStand')}
                    value={formData.kmStand.value}
                    onChange={(value) => onFormInputChange('kmStand', value)}
                    error={formData.kmStand.errorMessage}
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 4 }}>
                  <TextField
                    fullWidth
                    select
                    label={t('orders.paymentMethod')}
                    value={formData.paymentMethod.value}
                    onChange={(e) =>
                      onFormInputChange('paymentMethod', e.target.value)
                    }
                  >
                    <MenuItem value="">–</MenuItem>
                    <MenuItem value={PAYMENT_METHOD.CASH}>
                      {t('orders.paymentMethods.cash')}
                    </MenuItem>
                    <MenuItem value={PAYMENT_METHOD.BANK_TRANSFER}>
                      {t('orders.paymentMethods.bank_transfer')}
                    </MenuItem>
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, md: 4 }}>
                  <FormDatePicker
                    label={t('orders.paymentDueDate')}
                    field={formData.paymentDueDate}
                    onChange={(value) =>
                      onFormInputChange('paymentDueDate', value)
                    }
                  />
                </Grid>
              </Grid>
            </SectionCard>
            <SectionCard title={t('orders.description')}>
              <TextField
                fullWidth
                multiline
                rows={4}
                label={t('orders.description')}
                value={formData.description.value}
                onChange={(e) =>
                  onFormInputChange('description', e.target.value)
                }
              />
            </SectionCard>
            <Grid container spacing={3}>
              <Grid size={{ xs: 12, md: 6 }}>
                <SectionCard
                  title={t('orders.car')}
                  recordHref={
                    formData.carId.value != null
                      ? `/cars/${formData.carId.value}`
                      : undefined
                  }
                >
                  <CarAutocomplete
                    carId={formData.carId.value}
                    filterClientId={formData.clientId.value}
                    errorMessage={formData.carId.errorMessage}
                    onChange={(id, clientId) => {
                      onFormInputChange('carId', id);
                      if (
                        id !== null &&
                        clientId != null &&
                        formData.clientId.value === null
                      ) {
                        onFormInputChange('clientId', clientId);
                      }
                    }}
                  />
                </SectionCard>
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                <SectionCard
                  title={t('orders.client')}
                  recordHref={
                    formData.clientId.value != null
                      ? `/clients/${formData.clientId.value}`
                      : undefined
                  }
                >
                  <ClientAutocomplete
                    clientId={formData.clientId.value}
                    filterClientId={carClientId}
                    errorMessage={formData.clientId.errorMessage}
                    onChange={(id) => onFormInputChange('clientId', id)}
                  />
                </SectionCard>
              </Grid>
            </Grid>
            <SectionCard title={t('orders.positions.title')}>
              <OrderPositionsEditor
                positions={formData.positions}
                onAddHeading={addHeading}
                onAddItem={addItem}
                onUpdate={updatePosition}
                onMove={movePosition}
                onRemove={removePosition}
              />
              <Divider sx={{ mt: 2, mb: 1 }} />
              {/* on phones a total moves to the next line as a whole, instead of breaking between label and amount */}
              <Box
                sx={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'flex-end',
                  columnGap: 3,
                  rowGap: 0.5,
                  alignItems: 'baseline',
                }}
              >
                <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>
                  {t('orders.totals.net')}:{' '}
                  {formatNumber(totals.net, { currency: true })}
                </Typography>
                <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>
                  {t('orders.totals.vat', {
                    rate: Math.round(vatRate * 100),
                  })}
                  : {formatNumber(totals.vat, { currency: true })}
                </Typography>
                <Typography
                  variant="body1"
                  sx={{
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {t('orders.totals.gross')}:{' '}
                  {formatNumber(totals.gross, { currency: true })}
                </Typography>
              </Box>
            </SectionCard>

            {selectedOrderId != undefined && (
              <OrderDocumentsCard
                documents={documents}
                hasInvoice={hasInvoice}
              />
            )}
          </Stack>
        )}
      </DialogContent>
      {/* on small screens the long document buttons get a full-width row each, and cancel and save share the last row */}
      <DialogActions
        disableSpacing
        sx={{ flexWrap: 'wrap', gap: 1, px: 2, pb: 2 }}
      >
        <Button onClick={requestClose} sx={{ order: { xs: 1, sm: 0 } }}>
          {t('common.cancel')}
        </Button>
        <IfPermitted permission="data:edit">
          {selectedOrderId != undefined && (
            <>
              <Button
                variant="outlined"
                size="small"
                onClick={() =>
                  saveAsDocumentMutation.mutate(DOCUMENT_TYPE.OFFER)
                }
                disabled={areDocumentButtonsDisabled}
                sx={documentButtonSx}
                data-testid="button-order-save-as-offer"
              >
                {t('orders.saveAsOffer')}
              </Button>
              <Button
                variant="outlined"
                size="small"
                onClick={() =>
                  saveAsDocumentMutation.mutate(DOCUMENT_TYPE.INVOICE)
                }
                disabled={areDocumentButtonsDisabled || hasInvoice}
                sx={documentButtonSx}
                data-testid="button-order-save-as-invoice"
              >
                {t('orders.saveAsInvoice')}
              </Button>
            </>
          )}
          <Button
            variant="contained"
            startIcon={isSaving ? <CircularProgress size={20} /> : <SaveIcon />}
            onClick={save}
            disabled={isOrderPending || saveAsDocumentMutation.isPending}
            sx={{
              order: { xs: 2, sm: 0 },
              flex: { xs: '1 1 auto', sm: 'none' },
            }}
            data-testid="button-order-save"
          >
            {t('orders.save')}
          </Button>
        </IfPermitted>
      </DialogActions>
    </Dialog>
  );
}

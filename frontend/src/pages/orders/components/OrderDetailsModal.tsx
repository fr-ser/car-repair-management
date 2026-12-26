import {
  Assignment as AssignmentIcon,
  Close as CloseIcon,
  OpenInNew as OpenInNewIcon,
  Receipt as ReceiptIcon,
  Save as SaveIcon,
} from '@mui/icons-material';
import Autocomplete from '@mui/material/Autocomplete';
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
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import DecimalTextField from '@/src/components/DecimalTextField';
import DraftBanner from '@/src/components/DraftBanner';
import useNotification from '@/src/hooks/notification/useNotification';
import useConfirmDiscard from '@/src/hooks/useConfirmDiscard';
import useDebounce from '@/src/hooks/useDebounce';
import useIsSmallScreen from '@/src/hooks/useIsSmallScreen';
import useNewEntityDraft from '@/src/hooks/useNewEntityDraft';
import useSaveEntity from '@/src/hooks/useSaveEntity';
import { useOrderForm } from '@/src/pages/orders/useOrderForm.hook';
import * as apiService from '@/src/services/backend-service';
import {
  BackendCar,
  BackendClient,
  BackendDocument,
} from '@/src/types/backend-contracts';
import { DOCUMENT_TYPE } from '@/src/types/documents';
import { ORDER_STATUS, OrderForm, PAYMENT_METHOD } from '@/src/types/orders';
import { clientOptionLabel } from '@/src/utils/clients';
import { MAX_DATE, MIN_DATE } from '@/src/utils/dates';
import { getVatRate, invoiceTotals } from '@/src/utils/helpers';
import { documentTypeLabel } from '@/src/utils/labels';
import { formatNumber } from '@/src/utils/numbers';

import OrderPositionsEditor from './OrderPositionsEditor';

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

function CarAutocomplete({
  carId,
  filterClientId,
  errorMessage,
  onChange,
}: {
  carId: number | null;
  filterClientId: number | null;
  errorMessage?: string;
  onChange: (id: number | null, clientId: number | null) => void;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = React.useState('');
  const debouncedSearch = useDebounce(search, 300);

  const { data: carsData } = useQuery({
    queryKey: [
      'cars',
      { search: debouncedSearch, clientId: filterClientId ?? undefined },
    ],
    queryFn: () =>
      apiService.fetchCars(0, 20, debouncedSearch, filterClientId ?? undefined),
  });

  const { data: selectedCarData } = useQuery({
    queryKey: ['car', carId],
    queryFn: () => apiService.fetchCar(carId!),
    enabled: carId != null,
  });

  const carOptions = carsData?.data ?? [];

  const selectedCar =
    carId != null
      ? (carOptions.find((c) => c.id === carId) ?? selectedCarData ?? null)
      : null;

  const handleChange = (_: React.SyntheticEvent, value: BackendCar | null) => {
    onChange(value?.id ?? null, value?.clientId ?? null);
  };

  return (
    <Autocomplete
      options={carOptions}
      getOptionLabel={(option) =>
        `${option.carNumber ?? ''} – ${option.licensePlate}`
      }
      value={selectedCar}
      onChange={handleChange}
      onInputChange={(_, value, reason) => {
        if (reason === 'input') setSearch(value);
        else if (reason === 'clear') setSearch('');
      }}
      filterOptions={(x) => x}
      renderInput={(params) => (
        <TextField
          {...params}
          label={t('orders.car')}
          required
          error={!!errorMessage}
          helperText={errorMessage}
          slotProps={{
            ...params.slotProps,
            htmlInput: {
              ...params.slotProps.htmlInput,
              'data-testid': 'order-autocomplete-car',
            },
          }}
        />
      )}
    />
  );
}

function ClientAutocomplete({
  clientId,
  filterClientId,
  errorMessage,
  onChange,
}: {
  clientId: number | null;
  filterClientId: number | null;
  errorMessage?: string;
  onChange: (id: number | null) => void;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = React.useState('');
  const debouncedSearch = useDebounce(search, 300);

  const { data: clientsData } = useQuery({
    queryKey: ['clients', { search: debouncedSearch }],
    queryFn: () => apiService.fetchClients(0, 20, debouncedSearch),
    enabled: filterClientId == null,
  });

  const { data: selectedClientData } = useQuery({
    queryKey: ['client', clientId],
    queryFn: () => apiService.fetchClient(clientId!),
    enabled: clientId != null,
  });

  const { data: filteredClientData } = useQuery({
    queryKey: ['client', filterClientId],
    queryFn: () => apiService.fetchClient(filterClientId!),
    enabled: filterClientId != null,
  });

  const clientOptions: BackendClient[] =
    filterClientId != null
      ? filteredClientData
        ? [filteredClientData]
        : []
      : (clientsData?.data ?? []);

  const selectedClient =
    clientId != null
      ? (clientOptions.find((c) => c.id === clientId) ??
        (selectedClientData as BackendClient | undefined) ??
        null)
      : null;

  const handleChange = (
    _: React.SyntheticEvent,
    value: BackendClient | null,
  ) => {
    onChange(value?.id ?? null);
  };

  return (
    <Autocomplete
      options={clientOptions}
      getOptionLabel={(option) => clientOptionLabel(option)}
      value={selectedClient}
      onChange={handleChange}
      onInputChange={(_, value, reason) => {
        if (reason === 'input' && filterClientId == null) setSearch(value);
        else if (reason === 'clear') setSearch('');
      }}
      filterOptions={(x) => x}
      renderInput={(params) => (
        <TextField
          {...params}
          label={t('orders.client')}
          required
          error={!!errorMessage}
          helperText={errorMessage}
          slotProps={{
            ...params.slotProps,
            htmlInput: {
              ...params.slotProps.htmlInput,
              'data-testid': 'order-autocomplete-client',
            },
          }}
        />
      )}
    />
  );
}

function OrderDocumentsCard({ orderId }: { orderId: number }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const { data: documents, isPending } = useQuery({
    queryKey: ['documents', 'by-order', orderId],
    queryFn: () => apiService.fetchDocumentsByOrder(orderId),
  });

  return (
    <Card elevation={2}>
      <CardContent>
        <Typography
          variant="overline"
          sx={{ color: 'text.secondary', fontWeight: 600, display: 'block' }}
        >
          {t('orders.documents.title')}
        </Typography>
        {isPending && <CircularProgress size={20} />}
        {!isPending && (!documents || documents.length === 0) && (
          <Typography
            variant="body2"
            sx={{
              color: 'text.secondary',
            }}
          >
            {t('orders.documents.none')}
          </Typography>
        )}
        {documents && documents.length > 0 && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
            {documents.map((doc: BackendDocument) => (
              <Box
                key={doc.id}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1,
                  py: 0.5,
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                  '&:last-child': { borderBottom: 'none' },
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <AssignmentIcon
                    fontSize="small"
                    sx={{ color: 'text.secondary' }}
                  />
                  {/* on phones the date moves below the name; neither the number nor the date breaks at its hyphens */}
                  <Box
                    sx={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'baseline',
                      columnGap: 1,
                    }}
                  >
                    <Typography variant="body2">
                      {documentTypeLabel(doc.type, t)}{' '}
                      <Box component="span" sx={{ whiteSpace: 'nowrap' }}>
                        {doc.documentNumber}
                      </Box>
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{
                        color: 'text.secondary',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {doc.documentDate}
                    </Typography>
                  </Box>
                </Box>
                <Button
                  size="small"
                  sx={{ flexShrink: 0 }}
                  endIcon={<OpenInNewIcon fontSize="small" />}
                  onClick={() => navigate(`/documents/${doc.id}`)}
                >
                  {t('orders.documents.open')}
                </Button>
              </Box>
            ))}
          </Box>
        )}
      </CardContent>
    </Card>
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
  const vatAmount = totals.vat;
  const grossTotal = totals.gross;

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
          <Grid
            container
            spacing={4}
            sx={{
              pt: 1,
            }}
          >
            <Grid size={{ xs: 12 }}>
              {/* Daten card */}
              <Card elevation={2} sx={{ mb: 3 }}>
                <CardContent>
                  <Typography
                    variant="overline"
                    sx={{
                      color: 'text.secondary',
                      fontWeight: 600,
                      display: 'block',
                    }}
                  >
                    {t('orders.sections.data')}
                  </Typography>
                  <Grid container spacing={3}>
                    <Grid size={{ xs: 12, md: 6 }}>
                      <TextField
                        fullWidth
                        label={t('orders.orderTitle')}
                        required
                        value={formData.title.value}
                        onChange={(e) =>
                          onFormInputChange('title', e.target.value)
                        }
                        error={!!formData.title.errorMessage}
                        helperText={formData.title.errorMessage}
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
                      <DatePicker
                        minDate={MIN_DATE}
                        maxDate={MAX_DATE}
                        label={t('orders.orderDate')}
                        value={formData.orderDate.value}
                        onChange={(newValue) =>
                          onFormInputChange('orderDate', newValue)
                        }
                        slotProps={{
                          textField: {
                            fullWidth: true,
                            required: true,
                            error: !!formData.orderDate.errorMessage,
                            helperText: formData.orderDate.errorMessage,
                          },
                        }}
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
                </CardContent>
              </Card>

              {/* Info card */}
              <Card elevation={2} sx={{ mb: 3 }}>
                <CardContent>
                  <Typography
                    variant="overline"
                    sx={{
                      color: 'text.secondary',
                      fontWeight: 600,
                      display: 'block',
                    }}
                  >
                    {t('orders.sections.info')}
                  </Typography>
                  <Grid container spacing={3}>
                    <Grid size={{ xs: 12, md: 4 }}>
                      <DecimalTextField
                        id="kmStand"
                        label={t('orders.kmStand')}
                        value={formData.kmStand.value}
                        onChange={(value) =>
                          onFormInputChange('kmStand', value)
                        }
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
                      <DatePicker
                        minDate={MIN_DATE}
                        maxDate={MAX_DATE}
                        label={t('orders.paymentDueDate')}
                        value={formData.paymentDueDate.value}
                        onChange={(newValue) =>
                          onFormInputChange('paymentDueDate', newValue)
                        }
                        slotProps={{ textField: { fullWidth: true } }}
                      />
                    </Grid>
                  </Grid>
                </CardContent>
              </Card>

              {/* Beschreibung card */}
              <Card elevation={2} sx={{ mb: 3 }}>
                <CardContent>
                  <Typography
                    variant="overline"
                    sx={{
                      color: 'text.secondary',
                      fontWeight: 600,
                      display: 'block',
                    }}
                  >
                    {t('orders.description')}
                  </Typography>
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
                </CardContent>
              </Card>

              {/* Fahrzeug + Kunde */}
              <Grid container spacing={3} sx={{ mb: 3 }}>
                <Grid size={{ xs: 12, md: 6 }}>
                  {/* Fahrzeug card */}
                  <Card elevation={2}>
                    <CardContent>
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <Typography
                          variant="overline"
                          sx={{ color: 'text.secondary', fontWeight: 600 }}
                        >
                          {t('orders.car')}
                        </Typography>
                        {formData.carId.value != null && (
                          <Tooltip title={t('common.openInNewTab')}>
                            <IconButton
                              component="a"
                              href={`/cars/${formData.carId.value}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              size="small"
                              sx={{ color: 'action.active' }}
                            >
                              <OpenInNewIcon sx={{ fontSize: 16 }} />
                            </IconButton>
                          </Tooltip>
                        )}
                      </Box>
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
                    </CardContent>
                  </Card>
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  {/* Kunde card */}
                  <Card elevation={2}>
                    <CardContent>
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <Typography
                          variant="overline"
                          sx={{ color: 'text.secondary', fontWeight: 600 }}
                        >
                          {t('orders.client')}
                        </Typography>
                        {formData.clientId.value != null && (
                          <Tooltip title={t('common.openInNewTab')}>
                            <IconButton
                              component="a"
                              href={`/clients/${formData.clientId.value}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              size="small"
                              sx={{ color: 'action.active' }}
                            >
                              <OpenInNewIcon sx={{ fontSize: 16 }} />
                            </IconButton>
                          </Tooltip>
                        )}
                      </Box>
                      <ClientAutocomplete
                        clientId={formData.clientId.value}
                        filterClientId={carClientId}
                        errorMessage={formData.clientId.errorMessage}
                        onChange={(id) => onFormInputChange('clientId', id)}
                      />
                    </CardContent>
                  </Card>
                </Grid>
              </Grid>

              {/* Positionen card */}
              <Card elevation={2} sx={{ mb: 3 }}>
                <CardContent>
                  <Typography
                    variant="overline"
                    sx={{
                      color: 'text.secondary',
                      fontWeight: 600,
                      display: 'block',
                    }}
                  >
                    {t('orders.positions.title')}
                  </Typography>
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
                      : {formatNumber(vatAmount, { currency: true })}
                    </Typography>
                    <Typography
                      variant="body1"
                      sx={{
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {t('orders.totals.gross')}:{' '}
                      {formatNumber(grossTotal, { currency: true })}
                    </Typography>
                  </Box>
                </CardContent>
              </Card>

              {/* Dokumente card — only when editing an existing order */}
              {selectedOrderId != undefined && (
                <OrderDocumentsCard orderId={selectedOrderId} />
              )}
            </Grid>
          </Grid>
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
        {selectedOrderId != undefined && (
          <>
            <Button
              variant="outlined"
              size="small"
              onClick={() => saveAsDocumentMutation.mutate(DOCUMENT_TYPE.OFFER)}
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
              disabled={areDocumentButtonsDisabled}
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
          sx={{ order: { xs: 2, sm: 0 }, flex: { xs: '1 1 auto', sm: 'none' } }}
          data-testid="button-order-save"
        >
          {t('orders.save')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

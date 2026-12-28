import {
  Article as ArticleIcon,
  Close as CloseIcon,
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
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import TextField from '@mui/material/TextField';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import React from 'react';
import { useTranslation } from 'react-i18next';

import DecimalTextField from '@/src/components/DecimalTextField';
import useNotification from '@/src/hooks/notification/useNotification';
import useConfirmDiscard from '@/src/hooks/useConfirmDiscard';
import useIsSmallScreen from '@/src/hooks/useIsSmallScreen';
import { useArticleForm } from '@/src/pages/articles/useArticleForm.hook';
import * as apiService from '@/src/services/backend-service';
import { UpdateArticleRequest } from '@/src/types/articles';
import { BackendArticle } from '@/src/types/backend-contracts';
import { RequestError } from '@/src/types/errors';

type ArticleDetailsModalProps = {
  selectedArticle?: BackendArticle;
  isOpen: boolean;
  onClose: () => void;
};

export default function ArticleDetailsModal({
  selectedArticle,
  isOpen,
  onClose,
}: ArticleDetailsModalProps) {
  const { t } = useTranslation();
  const isSmallScreen = useIsSmallScreen();
  const { showNotification } = useNotification();

  const {
    formData,
    hasChanges,
    markAsSaved,
    reloadForm,
    onFormInputChange,
    getPayload,
  } = useArticleForm(selectedArticle);

  const queryClient = useQueryClient();

  async function handleSubmit() {
    if (selectedArticle !== undefined) {
      // The id is the primary key that order positions refer to, so it cannot change
      const payload: UpdateArticleRequest = getPayload();
      delete payload.id;
      await apiService.updateArticle(selectedArticle.id, payload);
    } else {
      await apiService.createArticle(getPayload());
    }
  }

  // state instead of mutation.isPending, which only changes some milliseconds after the click
  const [isSaving, setIsSaving] = React.useState(false);

  const mutation = useMutation({
    mutationFn: handleSubmit,
    onSuccess: () => {
      markAsSaved();
      showNotification({
        level: 'success',
        message:
          selectedArticle !== undefined
            ? t('articles.updated')
            : t('articles.created'),
      });
      queryClient.invalidateQueries({ queryKey: ['articles'] });
    },
    onError: (error: unknown) => {
      let message =
        error instanceof Error ? error.message : t('common.unknownError');
      if (error instanceof RequestError && error.status === 409) {
        message = t('articles.duplicateId');
      }
      showNotification({ level: 'error', message });
    },
    onSettled: () => setIsSaving(false),
  });

  const save = () => {
    if (isSaving) return;
    setIsSaving(true);
    mutation.mutate();
  };

  const onCleanAndClose = () => {
    reloadForm();
    onClose();
  };

  const requestClose = useConfirmDiscard({
    hasUnsavedChanges: isOpen && hasChanges && !isSaving,
    onClose: onCleanAndClose,
  });

  React.useEffect(() => {
    reloadForm(selectedArticle);
  }, [selectedArticle, reloadForm]);

  return (
    <Dialog
      open={isOpen}
      onClose={requestClose}
      maxWidth="sm"
      fullWidth
      // on phones the dialog's margins and rounded corners would only take space from the form
      fullScreen={isSmallScreen}
    >
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <ArticleIcon />
          {t('articles.dialogTitle')}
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
        <Grid
          container
          spacing={4}
          sx={{
            pt: 1,
          }}
        >
          <Grid size={{ xs: 12 }}>
            <Card elevation={2}>
              <CardContent>
                <Grid container spacing={3}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      fullWidth
                      label={t('articles.id')}
                      required
                      disabled={selectedArticle !== undefined}
                      value={formData.id.value}
                      onChange={(e) => onFormInputChange('id', e.target.value)}
                      error={!!formData.id.errorMessage}
                      helperText={formData.id.errorMessage}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      fullWidth
                      label={t('articles.description')}
                      required
                      value={formData.description.value}
                      onChange={(e) =>
                        onFormInputChange('description', e.target.value)
                      }
                      error={!!formData.description.errorMessage}
                      helperText={formData.description.errorMessage}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <DecimalTextField
                      id="price"
                      label={t('articles.price')}
                      required
                      value={formData.price.value}
                      onChange={(value) => onFormInputChange('price', value)}
                      error={formData.price.errorMessage}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <DecimalTextField
                      id="amount"
                      label={t('articles.amount')}
                      value={formData.amount.value}
                      onChange={(value) => onFormInputChange('amount', value)}
                      error={formData.amount.errorMessage}
                    />
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button onClick={requestClose}>{t('common.cancel')}</Button>
        <Button
          variant="contained"
          startIcon={isSaving ? <CircularProgress size={24} /> : <SaveIcon />}
          size="large"
          onClick={save}
          sx={{ flex: { xs: 1, sm: 'none' } }}
          data-testid="button-article-save"
        >
          {t('articles.save')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

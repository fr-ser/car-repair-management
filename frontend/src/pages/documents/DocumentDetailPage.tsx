import {
  ArrowBack as ArrowBackIcon,
  Assignment as AssignmentIcon,
  PictureAsPdf as PictureAsPdfIcon,
  Receipt as ReceiptIcon,
} from '@mui/icons-material';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardHeader from '@mui/material/CardHeader';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';

import useNotification from '@/src/hooks/notification/useNotification';
import * as apiService from '@/src/services/backend-service';
import { DOCUMENT_TYPE } from '@/src/types/documents';
import { documentTypeLabel } from '@/src/utils/labels';

import { DocumentView } from './components/DocumentView';

const queryClient = new QueryClient();

function DocumentDetailContent() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const documentId = Number(id);
  const { showNotification } = useNotification();
  const [isDownloading, setIsDownloading] = useState(false);

  const {
    data: document,
    isPending,
    isError,
  } = useQuery({
    queryKey: ['document', documentId],
    queryFn: () => apiService.fetchDocument(documentId),
    enabled: !isNaN(documentId),
  });

  return (
    <Box>
      <Card elevation={2} sx={{ mb: 2 }}>
        <CardHeader
          title={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <AssignmentIcon />
              <Typography variant="h6" component="h3" sx={{ fontWeight: 500 }}>
                {document
                  ? `${documentTypeLabel(document.type, t)} ${document.documentNumber ?? ''}`
                  : t('documents.document')}
              </Typography>
            </Box>
          }
          action={
            <Box
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'flex-end',
                gap: 1,
                '& > .MuiButton-root': { flexGrow: { xs: 1, sm: 0 } },
              }}
            >
              {document && (
                <Button
                  variant="contained"
                  color="primary"
                  startIcon={<PictureAsPdfIcon />}
                  size="small"
                  disabled={isDownloading}
                  onClick={async () => {
                    setIsDownloading(true);
                    try {
                      const downloadPromise =
                        apiService.downloadDocumentPdf(document);
                      showNotification({
                        message: t('documents.pdfGenerating'),
                        autoHideDuration: 8000,
                      });
                      await downloadPromise;
                    } catch (error) {
                      showNotification({
                        message:
                          error instanceof Error
                            ? error.message
                            : t('documents.pdfDownloadFailed'),
                        level: 'error',
                      });
                    } finally {
                      setIsDownloading(false);
                    }
                  }}
                  data-testid="button-document-download-pdf"
                >
                  {document.type === DOCUMENT_TYPE.INVOICE
                    ? t('documents.downloadInvoicePdf')
                    : t('documents.downloadPdf')}
                </Button>
              )}
              {document && (
                <Button
                  variant="contained"
                  color="secondary"
                  startIcon={<ReceiptIcon />}
                  size="small"
                  onClick={() => navigate(`/orders/${document.orderId}`)}
                  data-testid="button-document-go-to-order"
                >
                  {t('documents.goToOrder')}
                </Button>
              )}
              <Button
                variant="contained"
                color="secondary"
                startIcon={<ArrowBackIcon />}
                size="small"
                onClick={() => navigate('/documents')}
                data-testid="button-document-back"
              >
                {t('documents.backToList')}
              </Button>
            </Box>
          }
          sx={{
            flexWrap: 'wrap',
            gap: 1,
            '& .MuiCardHeader-action': {
              m: 0,
              ml: 'auto',
              width: { xs: '100%', sm: 'auto' },
              maxWidth: '100%',
            },
          }}
        />
      </Card>

      {isPending && (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      )}

      {isError && (
        <Typography color="error">{t('documents.loadFailed')}</Typography>
      )}

      {document && (
        <Card
          elevation={2}
          sx={{ maxWidth: '210mm', mx: 'auto', overflowX: 'auto' }}
        >
          <DocumentView document={document} />
        </Card>
      )}
    </Box>
  );
}

export default function DocumentDetailPage() {
  return (
    <QueryClientProvider client={queryClient}>
      <DocumentDetailContent />
    </QueryClientProvider>
  );
}

import {
  Assignment as AssignmentIcon,
  OpenInNew as OpenInNewIcon,
} from '@mui/icons-material';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import * as apiService from '@/src/services/backend-service';
import { documentTypeLabel } from '@/src/utils/labels';

import SectionCard from './SectionCard';

type OrderDocumentsCardProps = { orderId: number };

export default function OrderDocumentsCard({
  orderId,
}: OrderDocumentsCardProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const { data: documents, isPending } = useQuery({
    queryKey: ['documents', 'by-order', orderId],
    queryFn: () => apiService.fetchDocumentsByOrder(orderId),
  });

  return (
    <SectionCard title={t('orders.documents.title')}>
      {isPending && <CircularProgress size={20} />}
      {!isPending && !documents?.length && (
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
          {documents.map((doc) => (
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
    </SectionCard>
  );
}

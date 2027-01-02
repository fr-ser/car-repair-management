import {
  Assignment as AssignmentIcon,
  OpenInNew as OpenInNewIcon,
} from '@mui/icons-material';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import IfPermitted from '@/src/components/IfPermitted';
import { BackendDocument } from '@/src/types/backend-contracts';
import { documentTypeLabel } from '@/src/utils/labels';

import SectionCard from './SectionCard';

type OrderDocumentsCardProps = {
  /** undefined while they are loading */
  documents?: BackendDocument[];
  hasInvoice: boolean;
};

export default function OrderDocumentsCard({
  documents,
  hasInvoice,
}: OrderDocumentsCardProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <SectionCard title={t('orders.documents.title')}>
      {!documents && <CircularProgress size={20} />}
      {documents?.length === 0 && (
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
      {hasInvoice && (
        <IfPermitted permission="data:edit">
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>
            {t('orders.documents.onlyOneInvoice')}
          </Typography>
        </IfPermitted>
      )}
    </SectionCard>
  );
}

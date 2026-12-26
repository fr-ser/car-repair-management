import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import { useTranslation } from 'react-i18next';

import { formatDateTime } from '@/src/utils/dates';
import { Draft } from '@/src/utils/drafts';

type DraftBannerProps = {
  draft?: Draft<unknown>;
  onContinue: () => void;
  onDiscard: () => void;
};

/** Offers to continue what the user entered for a new entity earlier but did not save */
export default function DraftBanner({
  draft,
  onContinue,
  onDiscard,
}: DraftBannerProps) {
  const { t } = useTranslation();

  if (!draft) return null;

  const date = formatDateTime(draft.savedAt);
  return (
    <Alert
      severity="info"
      data-testid="draft-banner"
      sx={{ mb: 2, '& .MuiAlert-message': { flexGrow: 1, minWidth: 0 } }}
    >
      {/* on phones the buttons move below the text */}
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          columnGap: 2,
          rowGap: 0.5,
        }}
      >
        <Box sx={{ overflowWrap: 'anywhere' }}>
          {draft.label
            ? t('draft.messageWithLabel', { label: draft.label, date })
            : t('draft.message', { date })}{' '}
          {t('draft.overwriteHint')}
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button size="small" variant="outlined" onClick={onContinue}>
            {t('draft.continue')}
          </Button>
          <Button size="small" color="inherit" onClick={onDiscard}>
            {t('draft.discard')}
          </Button>
        </Box>
      </Box>
    </Alert>
  );
}

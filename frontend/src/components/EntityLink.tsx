import { OpenInNew as OpenInNewIcon } from '@mui/icons-material';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** A value of a table row with a small button that opens its entity in a new tab, without triggering the click of the row */
export default function EntityLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center' }}>
      {children}
      <Tooltip title={t('common.openInNewTab')}>
        <IconButton
          component="a"
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          size="small"
          sx={{ p: 0.25, ml: 0.5, color: 'action.active' }}
          onClick={(event) => event.stopPropagation()}
        >
          <OpenInNewIcon sx={{ fontSize: 14 }} />
        </IconButton>
      </Tooltip>
    </Box>
  );
}

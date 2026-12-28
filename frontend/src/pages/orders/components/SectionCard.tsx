import { OpenInNew as OpenInNewIcon } from '@mui/icons-material';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import SectionTitle from '@/src/components/SectionTitle';

type SectionCardProps = {
  title: string;
  /** Page of the selected record, opened in a new tab by a link next to the title */
  recordHref?: string;
  children: React.ReactNode;
};

/** A titled part of the order dialog */
export default function SectionCard({
  title,
  recordHref,
  children,
}: SectionCardProps) {
  const { t } = useTranslation();

  return (
    <Card elevation={2}>
      <CardContent>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <SectionTitle>{title}</SectionTitle>
          {recordHref && (
            <Tooltip title={t('common.openInNewTab')}>
              <IconButton
                component="a"
                href={recordHref}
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
        {children}
      </CardContent>
    </Card>
  );
}

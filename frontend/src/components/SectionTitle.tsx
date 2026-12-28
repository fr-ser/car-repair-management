import Typography from '@mui/material/Typography';
import * as React from 'react';

type SectionTitleProps = { children: React.ReactNode };

/** Title of a group of fields in the dialog of a record */
export default function SectionTitle({ children }: SectionTitleProps) {
  return (
    <Typography
      variant="overline"
      sx={{ color: 'text.secondary', fontWeight: 600, display: 'block' }}
    >
      {children}
    </Typography>
  );
}

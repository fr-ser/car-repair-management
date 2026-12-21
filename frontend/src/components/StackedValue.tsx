import Box from '@mui/material/Box';
import { ReactNode } from 'react';

import { ColumnBreakpoint } from '@/src/utils/responsiveColumns';

/**
 * The value of a table column that shows from `columnFrom` on, as a line below the main value of the row on
 * smaller screens (see `src/utils/responsiveColumns.ts`).
 * The label stands in for the column header, for values that do not explain themselves.
 * An empty value gets no line.
 */
export default function StackedValue({
  columnFrom,
  label,
  children,
}: {
  columnFrom: ColumnBreakpoint;
  label?: string;
  children: ReactNode;
}) {
  if (children == null || children === '') return null;
  return (
    <Box
      sx={{
        display: { xs: 'block', [columnFrom]: 'none' },
        typography: 'body2',
        color: 'text.secondary',
      }}
    >
      {label && `${label}: `}
      {children}
    </Box>
  );
}

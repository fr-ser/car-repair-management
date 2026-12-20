import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import type { Theme } from '@mui/material/styles';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { localeSettings } from '@/src/i18n/locale';
import {
  TableOverview,
  fetchDatabaseOverview,
} from '@/src/services/backend-service';
import { formatDateTime, formatRelativeTime } from '@/src/utils/dates';

/** The translation keys of the labels of the tables */
const TABLE_LABEL_KEYS = {
  Client: 'menu.clients',
  Car: 'menu.cars',
  Article: 'menu.articles',
  Order: 'menu.orders',
  Document: 'menu.documents',
} as const satisfies Record<TableOverview['table'], string>;

const headerSx = { fontWeight: 'bold', whiteSpace: 'nowrap' } as const;

// on small screens each table gets two lines instead of four columns: label, table name and count, then the creation time
const tableSx = (theme: Theme) => ({
  mt: 2,
  width: 'auto',
  [theme.breakpoints.down('sm')]: {
    // the hidden header below is placed relative to the table; otherwise it is placed relative to the page,
    // outside the app's scroll container, and makes the page taller than the screen
    position: 'relative',
    // the header stays for screen readers
    '& thead': {
      position: 'absolute',
      width: '1px',
      height: '1px',
      overflow: 'hidden',
      clipPath: 'inset(50%)',
    },
    '& tbody': { display: 'block' },
    '& tbody tr': {
      display: 'grid',
      gridTemplateColumns: 'auto minmax(0, 1fr) auto',
      alignItems: 'baseline',
      columnGap: 1.5,
      py: 0.75,
      borderBottom: 1,
      borderColor: 'divider',
    },
    '& tbody td': { display: 'block', p: 0, border: 0 },
    '& tbody td.table-name': { color: 'text.secondary' },
    '& tbody td.created': { gridColumn: '1 / -1' },
  },
});

/** How many rows the major tables have and when the newest one was created (in German local time) */
export default function DatabaseOverview() {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ['database-overview'],
    queryFn: fetchDatabaseOverview,
  });
  // the ages refer to when the overview was loaded, so they do not change until it is reloaded
  const loadedAt = query.dataUpdatedAt;
  // the most recently created first, empty tables (without a timestamp) last; ISO timestamps in UTC sort as text
  const rows = query.data
    ? [...query.data].sort((a, b) =>
        (b.lastCreatedAt ?? '').localeCompare(a.lastCreatedAt ?? ''),
      )
    : undefined;

  return (
    <Box>
      <Button
        variant="outlined"
        onClick={() => void query.refetch()}
        disabled={query.isFetching}
      >
        {t('debug.refresh')}
      </Button>
      {query.isFetching && <LinearProgress sx={{ mt: 2 }} />}
      {query.isError && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {query.error.message}
        </Alert>
      )}
      {rows && !query.isError && (
        <Table size="small" sx={tableSx} data-testid="database-overview">
          <TableHead>
            <TableRow>
              <TableCell sx={headerSx}>{t('debug.database.data')}</TableCell>
              <TableCell sx={headerSx}>{t('debug.database.table')}</TableCell>
              <TableCell sx={headerSx} align="right">
                {t('debug.database.count')}
              </TableCell>
              <TableCell sx={headerSx}>
                {t('debug.database.lastCreated')}
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.table}>
                <TableCell>{t(TABLE_LABEL_KEYS[row.table])}</TableCell>
                <TableCell
                  className="table-name"
                  sx={{ fontFamily: 'monospace', overflowWrap: 'anywhere' }}
                >
                  {row.table}
                </TableCell>
                <TableCell align="right">
                  {row.count.toLocaleString(localeSettings().intl)}
                </TableCell>
                <TableCell
                  className="created"
                  sx={{ whiteSpace: { sm: 'nowrap' } }}
                >
                  {/* on small screens the header is hidden */}
                  <Box
                    component="span"
                    sx={{
                      display: { sm: 'none' },
                      color: 'text.secondary',
                    }}
                  >
                    {t('debug.database.lastCreated')}:{' '}
                  </Box>
                  {row.lastCreatedAt === null ? (
                    <Box component="span" sx={{ color: 'text.disabled' }}>
                      –
                    </Box>
                  ) : (
                    <>
                      {formatDateTime(row.lastCreatedAt)}{' '}
                      <Box component="span" sx={{ color: 'text.secondary' }}>
                        ({formatRelativeTime(row.lastCreatedAt, loadedAt)})
                      </Box>
                    </>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Box>
  );
}

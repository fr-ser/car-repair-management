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

import {
  TableOverview,
  fetchDatabaseOverview,
} from '@/src/services/backend-service';

const TABLE_LABELS: Record<TableOverview['table'], string> = {
  Client: 'Kunden',
  Car: 'Autos',
  Article: 'Artikel',
  Order: 'Aufträge',
  Document: 'Dokumente',
};

const dateTimeFormat = new Intl.DateTimeFormat('de-DE', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Europe/Berlin',
});
const relativeTimeFormat = new Intl.RelativeTimeFormat('de');

/** How long before `loadedAt` (in milliseconds) the timestamp was, e.g. "vor 3 Stunden" */
function formatAge(timestamp: string, loadedAt: number): string {
  const minutes = Math.round(
    (new Date(timestamp).getTime() - loadedAt) / 60_000,
  );
  if (minutes === 0) return 'gerade eben';
  if (Math.abs(minutes) < 60) {
    return relativeTimeFormat.format(minutes, 'minute');
  }
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relativeTimeFormat.format(hours, 'hour');
  return relativeTimeFormat.format(Math.round(hours / 24), 'day');
}

const headerSx = { fontWeight: 'bold', whiteSpace: 'nowrap' } as const;

// on small screens each table gets two lines instead of four columns: label, table name and count, then the creation time
const tableSx = (theme: Theme) => ({
  mt: 2,
  width: 'auto',
  [theme.breakpoints.down('sm')]: {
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
        Aktualisieren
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
              <TableCell sx={headerSx}>Daten</TableCell>
              <TableCell sx={headerSx}>Tabelle</TableCell>
              <TableCell sx={headerSx} align="right">
                Anzahl
              </TableCell>
              <TableCell sx={headerSx}>Zuletzt erstellt</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.table}>
                <TableCell>{TABLE_LABELS[row.table]}</TableCell>
                <TableCell
                  className="table-name"
                  sx={{ fontFamily: 'monospace', overflowWrap: 'anywhere' }}
                >
                  {row.table}
                </TableCell>
                <TableCell align="right">
                  {row.count.toLocaleString('de-DE')}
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
                    Zuletzt erstellt:{' '}
                  </Box>
                  {row.lastCreatedAt === null ? (
                    <Box component="span" sx={{ color: 'text.disabled' }}>
                      –
                    </Box>
                  ) : (
                    <>
                      {dateTimeFormat.format(new Date(row.lastCreatedAt))}{' '}
                      <Box component="span" sx={{ color: 'text.secondary' }}>
                        ({formatAge(row.lastCreatedAt, loadedAt)})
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

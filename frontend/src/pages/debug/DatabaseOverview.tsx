import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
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

/** How many rows the major tables have and when the newest one was created (in German local time) */
export default function DatabaseOverview() {
  const query = useQuery({
    queryKey: ['database-overview'],
    queryFn: fetchDatabaseOverview,
  });
  // the ages refer to when the overview was loaded, so they do not change until it is reloaded
  const loadedAt = query.dataUpdatedAt;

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
      {query.data && !query.isError && (
        <Table
          size="small"
          sx={{ mt: 2, width: 'auto' }}
          data-testid="database-overview"
        >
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
            {query.data.map((row) => (
              <TableRow key={row.table}>
                <TableCell>{TABLE_LABELS[row.table]}</TableCell>
                <TableCell sx={{ fontFamily: 'monospace' }}>
                  {row.table}
                </TableCell>
                <TableCell align="right">
                  {row.count.toLocaleString('de-DE')}
                </TableCell>
                {row.lastCreatedAt === null ? (
                  <TableCell sx={{ color: 'text.disabled' }}>–</TableCell>
                ) : (
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    {dateTimeFormat.format(new Date(row.lastCreatedAt))}{' '}
                    <Box component="span" sx={{ color: 'text.secondary' }}>
                      ({formatAge(row.lastCreatedAt, loadedAt)})
                    </Box>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Box>
  );
}

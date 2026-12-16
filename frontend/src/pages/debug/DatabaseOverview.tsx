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
import dayjs from 'dayjs';

import {
  EntityOverview,
  fetchDatabaseOverview,
} from '@/src/services/backend-service';

const ENTITY_LABELS: Record<EntityOverview['entity'], string> = {
  clients: 'Kunden',
  cars: 'Autos',
  orders: 'Aufträge',
  documents: 'Dokumente',
  articles: 'Artikel',
};

/** How many rows the major tables have and when the newest one was created (in the browser's time zone) */
export default function DatabaseOverview() {
  const query = useQuery({
    queryKey: ['database-overview'],
    queryFn: fetchDatabaseOverview,
  });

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
      {query.data && (
        <Table size="small" sx={{ mt: 2 }} data-testid="database-overview">
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 'bold' }}>Tabelle</TableCell>
              <TableCell sx={{ fontWeight: 'bold' }} align="right">
                Anzahl
              </TableCell>
              <TableCell sx={{ fontWeight: 'bold' }}>
                Zuletzt erstellt
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {query.data.map((row) => (
              <TableRow key={row.entity}>
                <TableCell>{ENTITY_LABELS[row.entity]}</TableCell>
                <TableCell align="right">{row.count}</TableCell>
                <TableCell>
                  {row.lastCreatedAt
                    ? dayjs(row.lastCreatedAt).format('DD.MM.YYYY HH:mm')
                    : '–'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Box>
  );
}

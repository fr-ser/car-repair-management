import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useMutation } from '@tanstack/react-query';
import { FormEvent, KeyboardEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { runSqlQuery } from '@/src/services/backend-service';

function formatCell(value: unknown) {
  if (value === null) return 'NULL';
  return String(value);
}

// Read-only SQL access to the database; the backend rejects anything that would change data
export default function SqlQuery() {
  const { t } = useTranslation();
  const [sql, setSql] = useState(
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
  );
  const query = useMutation({ mutationFn: runSqlQuery });

  const run = (event?: FormEvent) => {
    event?.preventDefault();
    if (!sql.trim() || query.isPending) return;
    query.mutate(sql);
  };

  const runOnCtrlEnter = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) run();
  };

  const result = query.data;
  const rowCount = result?.rows.length ?? 0;

  return (
    <Box>
      <Stack component="form" onSubmit={run} spacing={2}>
        <TextField
          label={t('debug.sql.label')}
          multiline
          minRows={4}
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          onKeyDown={runOnCtrlEnter}
          helperText={t('debug.sql.hint')}
          slotProps={{
            htmlInput: { style: { fontFamily: 'monospace' } },
          }}
        />
        <Box>
          <Button
            type="submit"
            variant="contained"
            disabled={!sql.trim() || query.isPending}
          >
            {t('debug.sql.run')}
          </Button>
        </Box>
      </Stack>

      {query.isPending && <LinearProgress sx={{ mt: 2 }} />}
      {query.isError && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {query.error.message}
        </Alert>
      )}
      {result && (
        <Box sx={{ mt: 2 }}>
          <Typography variant="body2" color="text.secondary" gutterBottom>
            {t('debug.lines', { count: rowCount })}
            {result.truncated && ` ${t('debug.sql.truncated')}`}
          </Typography>
          <TableContainer sx={{ maxHeight: '70vh' }}>
            <Table size="small" stickyHeader data-testid="sql-result">
              <TableHead>
                <TableRow>
                  {result.columns.map((column, index) => (
                    // a query result has no ids and never reorders, so the position is the identity
                    // eslint-disable-next-line @eslint-react/no-array-index-key
                    <TableCell key={index} sx={{ fontWeight: 'bold' }}>
                      {column}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {result.rows.map((row, rowIndex) => (
                  // eslint-disable-next-line @eslint-react/no-array-index-key
                  <TableRow key={rowIndex}>
                    {row.map((value, columnIndex) => (
                      <TableCell
                        // eslint-disable-next-line @eslint-react/no-array-index-key
                        key={columnIndex}
                        sx={{
                          fontFamily: 'monospace',
                          whiteSpace: 'pre-wrap',
                          color: value === null ? 'text.disabled' : undefined,
                        }}
                      >
                        {formatCell(value)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      )}
    </Box>
  );
}

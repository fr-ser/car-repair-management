import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useState } from 'react';

import { LogFilter, logsUrl } from '@/src/services/backend-service';

// Developer-facing page, reached by double-clicking the title in the menu bar
export default function DebugPage() {
  const [filter, setFilter] = useState<Omit<LogFilter, 'download'>>({
    grep: '',
    exclude: '',
    ignoreCase: true,
    context: '',
    tail: '500',
  });

  const setField = (field: keyof typeof filter, value: string | boolean) =>
    setFilter((current) => ({ ...current, [field]: value }));

  return (
    <Box sx={{ p: 2 }}>
      <Typography variant="h6" gutterBottom>
        Debug: Logs
      </Typography>
      <Stack spacing={2} sx={{ maxWidth: 500 }}>
        <TextField
          label="Filter (Regex)"
          placeholder="error|warn"
          value={filter.grep}
          onChange={(e) => setField('grep', e.target.value)}
        />
        <TextField
          label="Ausschließen (Regex)"
          placeholder="non-browser|scanner"
          value={filter.exclude}
          onChange={(e) => setField('exclude', e.target.value)}
        />
        <TextField
          label="Kontextzeilen"
          type="number"
          slotProps={{ htmlInput: { min: 0 } }}
          value={filter.context}
          onChange={(e) => setField('context', e.target.value)}
        />
        <TextField
          label="Letzte Zeilen"
          type="number"
          helperText="Leer lassen für alle Zeilen"
          slotProps={{ htmlInput: { min: 1 } }}
          value={filter.tail}
          onChange={(e) => setField('tail', e.target.value)}
        />
        <FormControlLabel
          control={
            <Checkbox
              checked={filter.ignoreCase}
              onChange={(e) => setField('ignoreCase', e.target.checked)}
            />
          }
          label="Groß-/Kleinschreibung ignorieren"
        />
        <Stack direction="row" spacing={1}>
          <Button
            variant="contained"
            href={logsUrl({ ...filter, download: false })}
            target="_blank"
            rel="noopener"
          >
            Anzeigen
          </Button>
          <Button
            variant="outlined"
            href={logsUrl({ ...filter, download: true })}
          >
            Herunterladen
          </Button>
        </Stack>
      </Stack>
    </Box>
  );
}

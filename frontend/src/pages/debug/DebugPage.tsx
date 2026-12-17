import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import { FormEvent, ReactNode, useState } from 'react';

import {
  LogFilter,
  LogLevelFilter,
  fetchCurrentUser,
  fetchLogs,
  logsUrl,
} from '@/src/services/backend-service';

import DatabaseOverview from './DatabaseOverview';
import Fail2banOverview from './Fail2banOverview';
import SqlQuery from './SqlQuery';

type SearchFilter = Omit<LogFilter, 'download'>;
type DebugTab = 'logs' | 'fail2ban' | 'database' | 'sql';

// Developer-facing page, only in the navigation of the administration user (the backend also refuses everyone else)
export default function DebugPage() {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      <Box sx={{ p: 2 }}>
        <Typography variant="h6">Debug</Typography>
        <AdministrationOnly>
          <DebugTabs />
        </AdministrationOnly>
      </Box>
    </QueryClientProvider>
  );
}

function AdministrationOnly({ children }: { children: ReactNode }) {
  const { data: currentUser, error } = useQuery({
    queryKey: ['current-user'],
    queryFn: fetchCurrentUser,
  });

  if (error) return <Alert severity="error">{error.message}</Alert>;
  if (!currentUser) return <LinearProgress />;
  if (currentUser.role !== 'administration') {
    return (
      <Alert severity="info">
        Diese Seite ist nur für die Administration verfügbar.
      </Alert>
    );
  }
  return children;
}

function DebugTabs() {
  const [tab, setTab] = useState<DebugTab>('logs');
  // the fail2ban status loads when its tab is first opened, as fail2ban-client starts slowly on the Raspberry Pi
  const [fail2banOpened, setFail2banOpened] = useState(false);
  const selectTab = (value: DebugTab) => {
    setTab(value);
    if (value === 'fail2ban') setFail2banOpened(true);
  };
  return (
    <>
      <Tabs
        value={tab}
        onChange={(_, value: DebugTab) => selectTab(value)}
        variant="scrollable"
        sx={{ mb: 2 }}
      >
        <Tab label="Logs" value="logs" />
        <Tab label="fail2ban" value="fail2ban" />
        <Tab label="Datenbank" value="database" />
        <Tab label="SQL" value="sql" />
      </Tabs>
      {/* all tabs stay rendered, so their inputs and results remain when switching */}
      <Box role="tabpanel" hidden={tab !== 'logs'}>
        <LogSearch />
      </Box>
      <Box role="tabpanel" hidden={tab !== 'fail2ban'}>
        <Fail2banOverview enabled={fail2banOpened} />
      </Box>
      <Box role="tabpanel" hidden={tab !== 'database'}>
        <DatabaseOverview />
      </Box>
      <Box role="tabpanel" hidden={tab !== 'sql'}>
        <SqlQuery />
      </Box>
    </>
  );
}

function LogSearch() {
  const [filter, setFilter] = useState<SearchFilter>({
    level: '',
    grep: '',
    exclude: '',
    ignoreCase: true,
    context: '',
    tail: '30',
  });
  // the filter of the last search; typing in the form does not search by itself
  const [searchedFilter, setSearchedFilter] = useState<SearchFilter | null>(
    null,
  );

  const logs = useQuery({
    queryKey: ['logs', searchedFilter],
    queryFn: () => fetchLogs(searchedFilter!),
    enabled: searchedFilter !== null,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const setField = (field: keyof SearchFilter, value: string | boolean) =>
    setFilter((current) => ({ ...current, [field]: value }));

  const searchWith = (nextFilter: SearchFilter) => {
    // searching again with the same filter loads the latest log lines
    if (JSON.stringify(nextFilter) === JSON.stringify(searchedFilter)) {
      void logs.refetch();
    } else {
      setSearchedFilter({ ...nextFilter });
    }
  };

  const search = (event: FormEvent) => {
    event.preventDefault();
    searchWith(filter);
  };

  // a quick filter: choosing a level searches right away, with the other filters of the form
  const selectLevel = (level: LogLevelFilter | null) => {
    if (level === null) return; // clicking the selected level again keeps it
    const nextFilter = { ...filter, level };
    setFilter(nextFilter);
    searchWith(nextFilter);
  };

  const lineCount = logs.data ? logs.data.split('\n').length - 1 : 0;

  return (
    <Box>
      <Stack
        component="form"
        onSubmit={search}
        spacing={2}
        sx={{ maxWidth: 500 }}
      >
        <ToggleButtonGroup
          exclusive
          size="small"
          aria-label="Level"
          value={filter.level}
          onChange={(_, level: LogLevelFilter | null) => selectLevel(level)}
        >
          <ToggleButton value="">Alle</ToggleButton>
          <ToggleButton value="warn">Warnungen und Fehler</ToggleButton>
          <ToggleButton value="error">Nur Fehler</ToggleButton>
        </ToggleButtonGroup>
        <TextField
          label="Filter (Regex)"
          placeholder="z.B. status:5|Dropbox"
          value={filter.grep}
          onChange={(e) => setField('grep', e.target.value)}
        />
        <TextField
          label="Ausschließen (Regex)"
          placeholder="z.B. non-browser|scanner"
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
          <Button type="submit" variant="contained">
            Suchen
          </Button>
          {/* the logs of the last search, or before the first one those of the form */}
          <Button
            variant="outlined"
            href={logsUrl({ ...(searchedFilter ?? filter), download: true })}
          >
            Herunterladen
          </Button>
        </Stack>
      </Stack>

      {logs.isFetching && <LinearProgress sx={{ mt: 2 }} />}
      {logs.isError && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {logs.error.message}
        </Alert>
      )}
      {logs.data !== undefined && !logs.isError && (
        <Box sx={{ mt: 2 }}>
          <Typography variant="body2" color="text.secondary" gutterBottom>
            {lineCount === 0
              ? 'Keine Treffer'
              : lineCount === 1
                ? '1 Zeile'
                : `${lineCount} Zeilen`}
          </Typography>
          {lineCount > 0 && (
            <Box
              component="pre"
              data-testid="log-output"
              sx={{
                m: 0,
                p: 1,
                maxHeight: '70vh',
                overflow: 'auto',
                bgcolor: 'grey.100',
                fontSize: '0.75rem',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-all',
              }}
            >
              {logs.data}
            </Box>
          )}
        </Box>
      )}
    </Box>
  );
}

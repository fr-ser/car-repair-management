import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import {
  Fail2banJail,
  Fail2banStatus,
  fetchFail2banStatus,
} from '@/src/services/backend-service';

function PlainText({ children }: { children: string }) {
  return (
    <Box
      component="pre"
      sx={{
        m: 0,
        fontSize: '0.75rem',
        whiteSpace: 'pre-wrap',
        overflowWrap: 'anywhere',
        // fail2ban separates labels and values with tabs, which are too wide for a phone
        tabSize: 2,
      }}
    >
      {children}
    </Box>
  );
}

function Jail({ jail }: { jail: Fail2banJail }) {
  const { t } = useTranslation();
  return (
    // a box with a title bar, so that it is clear where each jail starts and ends
    <Paper
      variant="outlined"
      component="section"
      sx={{ overflow: 'hidden' }}
      data-testid={`fail2ban-jail-${jail.name}`}
    >
      <Typography
        variant="subtitle1"
        component="h2"
        sx={{
          px: 1.5,
          py: 0.75,
          bgcolor: 'grey.100',
          borderBottom: 1,
          borderColor: 'divider',
          fontWeight: 'bold',
        }}
      >
        {jail.name}
      </Typography>
      <Stack spacing={1} sx={{ p: 1.5 }}>
        <PlainText>{jail.status}</PlainText>
        <Typography variant="body2" component="h3" sx={{ fontWeight: 'bold' }}>
          {t('debug.fail2ban.configuration')}
        </Typography>
        {jail.settings === null ? (
          <Typography variant="body2" color="text.secondary">
            {t('debug.fail2ban.noConfiguration')}
          </Typography>
        ) : (
          <PlainText>{jail.settings}</PlainText>
        )}
      </Stack>
    </Paper>
  );
}

function StatusDetails({ status }: { status: Fail2banStatus }) {
  const { t } = useTranslation();
  if (status.state === 'not_installed') {
    return <Alert severity="info">{t('debug.fail2ban.notInstalled')}</Alert>;
  }
  if (status.state === 'not_running') {
    return (
      <Alert severity="error">
        {t('debug.fail2ban.notRunning')}: {status.detail}
      </Alert>
    );
  }
  if (status.jails.length === 0) {
    return <Alert severity="warning">{t('debug.fail2ban.noJails')}</Alert>;
  }
  return (
    <Stack spacing={3}>
      {status.jails.map((jail) => (
        <Jail key={jail.name} jail={jail} />
      ))}
    </Stack>
  );
}

/**
 * The status of fail2ban, which blocks IP addresses after too many failed logins or rejected requests: for each jail
 * what fail2ban prints about the failed logins and bans, and its settings, both as plain text.
 * It loads only once `enabled`, as fail2ban-client starts slowly on the Raspberry Pi.
 */
export default function Fail2banOverview({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ['fail2ban-status'],
    queryFn: fetchFail2banStatus,
    enabled,
    retry: false,
    refetchOnWindowFocus: false,
  });

  return (
    <Stack spacing={2}>
      <Box>
        <Button
          variant="outlined"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
        >
          {t('debug.refresh')}
        </Button>
      </Box>
      {query.isFetching && <LinearProgress />}
      {query.isError && <Alert severity="error">{query.error.message}</Alert>}
      {query.data && !query.isError && <StatusDetails status={query.data} />}
    </Stack>
  );
}

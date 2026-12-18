import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import type { Theme } from '@mui/material/styles';
import { useQuery } from '@tanstack/react-query';

import {
  Fail2banJail,
  Fail2banStatus,
  fetchFail2banStatus,
} from '@/src/services/backend-service';
import { formatDateTime, formatRelativeTime } from '@/src/utils/dates';

/** The jails of deployment-car-repair/fail2ban/jail.local; others are named by their jail name */
const JAIL_LABELS: Record<string, string> = {
  sshd: 'SSH-Anmeldungen',
  'car-repair': 'Anmeldungen in der App',
  'car-repair-scanner': 'Angriffsversuche auf die App',
  'car-repair-non-browser': 'Anfragen ohne Browser an die App',
};

const headerSx = { fontWeight: 'bold', whiteSpace: 'nowrap' } as const;

// on small screens each ban gets three lines instead of three columns
const bansTableSx = (theme: Theme) => ({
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
      display: 'block',
      py: 0.75,
      borderBottom: 1,
      borderColor: 'divider',
    },
    '& tbody td': { display: 'block', p: 0, border: 0 },
  },
});

/** A label that only small screens show, where the table header is hidden */
function SmallScreenLabel({ children }: { children: string }) {
  return (
    <Box
      component="span"
      sx={{ display: { sm: 'none' }, color: 'text.secondary' }}
    >
      {children}{' '}
    </Box>
  );
}

function Jail({ jail, loadedAt }: { jail: Fail2banJail; loadedAt: number }) {
  const formatTime = (timestamp: string) =>
    `${formatDateTime(timestamp)} (${formatRelativeTime(timestamp, loadedAt)})`;
  const counters = [
    ['Fehlversuche, die für eine Sperre zählen', jail.currentlyFailed],
    ['Fehlversuche seit dem Start von fail2ban', jail.totalFailed],
    ['Sperren seit dem Start von fail2ban', jail.totalBanned],
  ] as const;

  return (
    <Stack
      component="section"
      spacing={1}
      data-testid={`fail2ban-jail-${jail.name}`}
    >
      <Typography
        variant="subtitle1"
        component="h2"
        sx={{ fontWeight: 'bold' }}
      >
        {JAIL_LABELS[jail.name] ?? jail.name}{' '}
        <Box
          component="span"
          sx={{
            fontFamily: 'monospace',
            fontWeight: 'normal',
            color: 'text.secondary',
          }}
        >
          {jail.name}
        </Box>
      </Typography>
      <Box
        component="dl"
        sx={{
          m: 0,
          display: 'grid',
          gridTemplateColumns: 'auto auto',
          justifyContent: 'start',
          columnGap: 2,
          fontSize: '0.875rem',
          '& dd': { m: 0, textAlign: 'right' },
        }}
      >
        {counters.map(([label, value]) => (
          <Box key={label} sx={{ display: 'contents' }}>
            <dt>{label}</dt>
            <dd>{value.toLocaleString('de-DE')}</dd>
          </Box>
        ))}
      </Box>
      {jail.bans.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          Keine gesperrten Adressen.
        </Typography>
      ) : (
        <Table size="small" sx={bansTableSx}>
          <TableHead>
            <TableRow>
              <TableCell sx={headerSx}>IP-Adresse</TableCell>
              <TableCell sx={headerSx}>Gesperrt seit</TableCell>
              <TableCell sx={headerSx}>Gesperrt bis</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {jail.bans.map((ban) => (
              <TableRow key={ban.ip}>
                <TableCell
                  sx={{ fontFamily: 'monospace', overflowWrap: 'anywhere' }}
                >
                  {ban.ip}
                </TableCell>
                <TableCell sx={{ whiteSpace: { sm: 'nowrap' } }}>
                  <SmallScreenLabel>Gesperrt seit:</SmallScreenLabel>
                  {formatTime(ban.bannedSince)}
                </TableCell>
                <TableCell sx={{ whiteSpace: { sm: 'nowrap' } }}>
                  <SmallScreenLabel>Gesperrt bis:</SmallScreenLabel>
                  {ban.bannedUntil === null
                    ? 'dauerhaft'
                    : formatTime(ban.bannedUntil)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Stack>
  );
}

function StatusDetails({
  status,
  loadedAt,
}: {
  status: Fail2banStatus;
  loadedAt: number;
}) {
  if (status.state === 'not_installed') {
    return (
      <Alert severity="info">
        fail2ban ist auf diesem Rechner nicht installiert.
      </Alert>
    );
  }
  if (status.state === 'not_running') {
    return (
      <Alert severity="error">
        fail2ban läuft nicht oder ist für die App nicht erreichbar:{' '}
        {status.detail}
      </Alert>
    );
  }
  if (status.jails.length === 0) {
    return (
      <Alert severity="warning">
        fail2ban läuft, überwacht aber keine Anmeldungen.
      </Alert>
    );
  }
  return (
    <Stack spacing={3}>
      {status.jails.map((jail) => (
        <Jail key={jail.name} jail={jail} loadedAt={loadedAt} />
      ))}
    </Stack>
  );
}

/**
 * The status of fail2ban, which blocks IP addresses after too many failed logins or rejected requests: for each jail
 * the failed logins and the banned addresses, with when their ban started and ends (in German local time).
 * It loads only once `enabled`, as fail2ban-client starts slowly on the Raspberry Pi.
 */
export default function Fail2banOverview({ enabled }: { enabled: boolean }) {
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
          Aktualisieren
        </Button>
      </Box>
      {query.isFetching && <LinearProgress />}
      {query.isError && <Alert severity="error">{query.error.message}</Alert>}
      {query.data && !query.isError && (
        // the relative times refer to when the status was loaded, so they do not change until it is reloaded
        <StatusDetails status={query.data} loadedAt={query.dataUpdatedAt} />
      )}
    </Stack>
  );
}

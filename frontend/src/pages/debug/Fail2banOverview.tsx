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
import { useTranslation } from 'react-i18next';

import { localeSettings } from '@/src/i18n/locale';
import type de from '@/src/i18n/locales/de';
import {
  Fail2banJail,
  Fail2banStatus,
  fetchFail2banStatus,
} from '@/src/services/backend-service';
import { formatDateTime, formatRelativeTime } from '@/src/utils/dates';

/** The translation keys of the jails of deployment-car-repair/fail2ban/jail.local; others are named by their jail name */
type JailLabelKey =
  `debug.fail2ban.jails.${keyof (typeof de)['debug']['fail2ban']['jails']}`;
const JAIL_LABEL_KEYS: Record<string, JailLabelKey | undefined> = {
  sshd: 'debug.fail2ban.jails.sshd',
  'car-repair': 'debug.fail2ban.jails.app',
  'car-repair-scanner': 'debug.fail2ban.jails.scanner',
  'car-repair-non-browser': 'debug.fail2ban.jails.nonBrowser',
};

const headerSx = { fontWeight: 'bold', whiteSpace: 'nowrap' } as const;

// on small screens each ban gets three lines instead of three columns
const bansTableSx = (theme: Theme) => ({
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

/** The addresses of a jail with too many bans to show each in detail */
function BannedIpList({ ips }: { ips: string[] }) {
  const { t } = useTranslation();
  return (
    <>
      <Typography variant="body2">
        {t('debug.fail2ban.bannedAddresses', { count: ips.length })}
      </Typography>
      <Box
        component="ul"
        sx={{
          m: 0,
          p: 0,
          listStyle: 'none',
          display: 'flex',
          flexWrap: 'wrap',
          columnGap: 2,
          fontFamily: 'monospace',
          fontSize: '0.875rem',
          '& li': { overflowWrap: 'anywhere' },
        }}
      >
        {ips.map((ip) => (
          <li key={ip}>{ip}</li>
        ))}
      </Box>
    </>
  );
}

function Jail({ jail, loadedAt }: { jail: Fail2banJail; loadedAt: number }) {
  const { t } = useTranslation();
  const formatTime = (timestamp: string) =>
    `${formatDateTime(timestamp)} (${formatRelativeTime(timestamp, loadedAt)})`;
  const counters = [
    [t('debug.fail2ban.currentlyFailed'), jail.currentlyFailed],
    [t('debug.fail2ban.totalFailed'), jail.totalFailed],
    [t('debug.fail2ban.totalBanned'), jail.totalBanned],
  ] as const;
  const jailLabelKey = JAIL_LABEL_KEYS[jail.name];
  const jailLabel = jailLabelKey ? t(jailLabelKey) : jail.name;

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
        {jailLabel}{' '}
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
            <dd>{value.toLocaleString(localeSettings().intl)}</dd>
          </Box>
        ))}
      </Box>
      {jail.bans === null ? (
        <BannedIpList ips={jail.bannedIps} />
      ) : jail.bans.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          {t('debug.fail2ban.noBans')}
        </Typography>
      ) : (
        <Table size="small" sx={bansTableSx}>
          <TableHead>
            <TableRow>
              <TableCell sx={headerSx}>{t('debug.fail2ban.ip')}</TableCell>
              <TableCell sx={headerSx}>
                {t('debug.fail2ban.bannedSince')}
              </TableCell>
              <TableCell sx={headerSx}>
                {t('debug.fail2ban.bannedUntil')}
              </TableCell>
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
                  <SmallScreenLabel>
                    {`${t('debug.fail2ban.bannedSince')}:`}
                  </SmallScreenLabel>
                  {formatTime(ban.bannedSince)}
                </TableCell>
                <TableCell sx={{ whiteSpace: { sm: 'nowrap' } }}>
                  <SmallScreenLabel>
                    {`${t('debug.fail2ban.bannedUntil')}:`}
                  </SmallScreenLabel>
                  {ban.bannedUntil === null
                    ? t('debug.fail2ban.permanent')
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
        <Jail key={jail.name} jail={jail} loadedAt={loadedAt} />
      ))}
    </Stack>
  );
}

/**
 * The status of fail2ban, which blocks IP addresses after too many failed logins or rejected requests: for each jail
 * the failed logins and the banned addresses, with when their ban started and ends (in German local time)
 * unless there are many.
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
      {query.data && !query.isError && (
        // the relative times refer to when the status was loaded, so they do not change until it is reloaded
        <StatusDetails status={query.data} loadedAt={query.dataUpdatedAt} />
      )}
    </Stack>
  );
}

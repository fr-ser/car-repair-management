import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import type { Breakpoint, Theme } from '@mui/material/styles';
import { useQuery } from '@tanstack/react-query';
import { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { localeSettings } from '@/src/i18n/locale';
import {
  LastPageLoad,
  TableOverview,
  fetchDatabaseOverview,
  fetchLastPageLoads,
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

/** The translation keys of the device types that the backend reads from the user agent */
const DEVICE_TYPE_KEYS = {
  mobile: 'debug.activity.deviceTypes.mobile',
  tablet: 'debug.activity.deviceTypes.tablet',
  desktop: 'debug.activity.deviceTypes.desktop',
  tv: 'debug.activity.deviceTypes.tv',
} as const;

const headerSx = { fontWeight: 'bold', whiteSpace: 'nowrap' } as const;

/**
 * On screens below the breakpoint each row gets a few lines instead of its columns.
 * The hidden header stays for screen readers.
 */
const stackedTableSx =
  (
    breakpoint: Breakpoint,
    gridTemplateColumns: string,
    fullWidthCells: string,
  ) =>
  (theme: Theme) => ({
    mt: 1,
    width: 'auto',
    [theme.breakpoints.down(breakpoint)]: {
      // the hidden header below is placed relative to the table; otherwise it is placed relative to the page,
      // outside the app's scroll container, and makes the page taller than the screen
      position: 'relative',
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
        gridTemplateColumns,
        alignItems: 'baseline',
        columnGap: 1.5,
        py: 0.75,
        borderBottom: 1,
        borderColor: 'divider',
      },
      '& tbody td': { display: 'block', p: 0, border: 0 },
      '& tbody td.secondary': { color: 'text.secondary' },
      [fullWidthCells]: { gridColumn: '1 / -1' },
    },
  });

// database: label, table name and count, then the time of the latest change
const databaseTableSx = stackedTableSx(
  'sm',
  'auto minmax(0, 1fr) auto',
  '& tbody td.updated',
);
// users: the user and the time, then the assistant, the device and the sizes
// its columns need more space than those of the database
const USERS_BREAKPOINT = 'md';
const usersTableSx = stackedTableSx(
  USERS_BREAKPOINT,
  'auto minmax(0, 1fr)',
  '& tbody td.assistant, & tbody td.device, & tbody td.size',
);

/** A label in front of the value on small screens, where the header is hidden */
function SmallScreenLabel({
  breakpoint = 'sm',
  children,
}: {
  breakpoint?: Breakpoint;
  children: ReactNode;
}) {
  return (
    <Box
      component="span"
      sx={{ display: { [breakpoint]: 'none' }, color: 'text.secondary' }}
    >
      {children}:{' '}
    </Box>
  );
}

/** The timestamp in German local time and how long before `loadedAt` it was */
function Timestamp({
  timestamp,
  loadedAt,
}: {
  timestamp: string;
  loadedAt: number;
}) {
  return (
    <>
      {formatDateTime(timestamp)}{' '}
      <Box component="span" sx={{ color: 'text.secondary' }}>
        ({formatRelativeTime(timestamp, loadedAt)})
      </Box>
    </>
  );
}

/**
 * The latest page load of each user with its device and the latest use of their AI assistants,
 * and how many rows the major tables have and when one was last created or changed
 */
export default function ActivityOverview() {
  const { t } = useTranslation();
  const pageLoads = useQuery({
    queryKey: ['last-page-loads'],
    queryFn: fetchLastPageLoads,
  });
  const database = useQuery({
    queryKey: ['database-overview'],
    queryFn: fetchDatabaseOverview,
  });
  const isFetching = pageLoads.isFetching || database.isFetching;
  const error = pageLoads.error ?? database.error;

  const refresh = () => {
    void pageLoads.refetch();
    void database.refetch();
  };

  return (
    <Box>
      <Button variant="outlined" onClick={refresh} disabled={isFetching}>
        {t('debug.refresh')}
      </Button>
      {isFetching && <LinearProgress sx={{ mt: 2 }} />}
      {error && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {error.message}
        </Alert>
      )}
      {pageLoads.data && database.data && !error && (
        <>
          <Typography variant="subtitle1" component="h2" sx={{ mt: 2 }}>
            {t('debug.activity.users')}
          </Typography>
          <UserActivity
            pageLoads={pageLoads.data}
            loadedAt={pageLoads.dataUpdatedAt}
          />
          <Typography variant="subtitle1" component="h2" sx={{ mt: 3 }}>
            {t('debug.activity.database')}
          </Typography>
          <DatabaseActivity
            tables={database.data}
            loadedAt={database.dataUpdatedAt}
          />
        </>
      )}
    </Box>
  );
}

/** The latest page load of each user, the most recent first (as the backend sorts them) */
function UserActivity({
  pageLoads,
  loadedAt,
}: {
  pageLoads: LastPageLoad[];
  loadedAt: number;
}) {
  const { t } = useTranslation();

  if (pageLoads.length === 0) {
    return (
      <Typography color="text.secondary" data-testid="user-activity-empty">
        {t('debug.activity.noPageLoads')}
      </Typography>
    );
  }

  /** The device type, OS and browser, leaving out what the user agent did not tell */
  const describeDevice = (pageLoad: LastPageLoad) => {
    const { deviceType } = pageLoad;
    const type =
      deviceType === null
        ? t('debug.activity.unknown')
        : deviceType in DEVICE_TYPE_KEYS
          ? t(DEVICE_TYPE_KEYS[deviceType as keyof typeof DEVICE_TYPE_KEYS])
          : deviceType;
    return [type, pageLoad.os, pageLoad.browser].filter(Boolean).join(', ');
  };
  const formatScreen = (pageLoad: LastPageLoad) => {
    const pixelRatio = pageLoad.pixelRatio.toLocaleString(
      localeSettings().intl,
      { maximumFractionDigits: 2 },
    );
    return `${pageLoad.screenWidth}×${pageLoad.screenHeight}, ${pixelRatio}x`;
  };

  return (
    <Table size="small" sx={usersTableSx} data-testid="user-activity">
      <TableHead>
        <TableRow>
          <TableCell sx={headerSx}>{t('debug.activity.user')}</TableCell>
          <TableCell sx={headerSx}>
            {t('debug.activity.lastPageLoad')}
          </TableCell>
          <TableCell sx={headerSx}>
            {t('debug.activity.lastAssistantUse')}
          </TableCell>
          <TableCell sx={headerSx}>{t('debug.activity.device')}</TableCell>
          <TableCell sx={headerSx}>{t('debug.activity.window')}</TableCell>
          <TableCell sx={headerSx}>{t('debug.activity.screen')}</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {pageLoads.map((pageLoad) => (
          <TableRow key={pageLoad.userName}>
            <TableCell
              sx={{
                fontWeight: 500,
                // in a column of its own, only a name that is too long breaks within a word
                overflowWrap: {
                  xs: 'anywhere',
                  [USERS_BREAKPOINT]: 'break-word',
                },
              }}
            >
              {pageLoad.userName}
            </TableCell>
            <TableCell
              sx={{
                textAlign: { xs: 'right', [USERS_BREAKPOINT]: 'left' },
              }}
            >
              <Timestamp timestamp={pageLoad.updatedAt} loadedAt={loadedAt} />
            </TableCell>
            <TableCell className="assistant" sx={{ overflowWrap: 'anywhere' }}>
              <SmallScreenLabel breakpoint={USERS_BREAKPOINT}>
                {t('debug.activity.lastAssistantUse')}
              </SmallScreenLabel>
              {pageLoad.lastAssistantUse === null ? (
                <Box component="span" sx={{ color: 'text.disabled' }}>
                  –
                </Box>
              ) : (
                <>
                  <Timestamp
                    timestamp={pageLoad.lastAssistantUse.lastUsedAt}
                    loadedAt={loadedAt}
                  />
                  , {pageLoad.lastAssistantUse.clientName}
                </>
              )}
            </TableCell>
            {/* the full user agent tells more, e.g. the model of some Android phones */}
            <TableCell
              className="device"
              title={pageLoad.userAgent ?? undefined}
            >
              {describeDevice(pageLoad)}
            </TableCell>
            <TableCell className="size" sx={{ whiteSpace: 'nowrap' }}>
              <SmallScreenLabel breakpoint={USERS_BREAKPOINT}>
                {t('debug.activity.window')}
              </SmallScreenLabel>
              {`${pageLoad.windowWidth}×${pageLoad.windowHeight}`}
            </TableCell>
            <TableCell className="size" sx={{ whiteSpace: 'nowrap' }}>
              <SmallScreenLabel breakpoint={USERS_BREAKPOINT}>
                {t('debug.activity.screen')}
              </SmallScreenLabel>
              {formatScreen(pageLoad)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** How many rows the major tables have and when one was last created or changed, the most recently changed first */
function DatabaseActivity({
  tables,
  loadedAt,
}: {
  tables: TableOverview[];
  loadedAt: number;
}) {
  const { t } = useTranslation();
  // empty tables (without a timestamp) last; ISO timestamps in UTC sort as text
  const rows = [...tables].sort((a, b) =>
    (b.lastUpdatedAt ?? '').localeCompare(a.lastUpdatedAt ?? ''),
  );

  return (
    <Table size="small" sx={databaseTableSx} data-testid="database-overview">
      <TableHead>
        <TableRow>
          <TableCell sx={headerSx}>{t('debug.database.data')}</TableCell>
          <TableCell sx={headerSx}>{t('debug.database.table')}</TableCell>
          <TableCell sx={headerSx} align="right">
            {t('debug.database.count')}
          </TableCell>
          <TableCell sx={headerSx}>{t('debug.database.lastUpdated')}</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.table}>
            <TableCell>{t(TABLE_LABEL_KEYS[row.table])}</TableCell>
            <TableCell
              className="secondary"
              sx={{ fontFamily: 'monospace', overflowWrap: 'anywhere' }}
            >
              {row.table}
            </TableCell>
            <TableCell align="right">
              {row.count.toLocaleString(localeSettings().intl)}
            </TableCell>
            <TableCell
              className="updated"
              sx={{ whiteSpace: { sm: 'nowrap' } }}
            >
              <SmallScreenLabel>
                {t('debug.database.lastUpdated')}
              </SmallScreenLabel>
              {row.lastUpdatedAt === null ? (
                <Box component="span" sx={{ color: 'text.disabled' }}>
                  –
                </Box>
              ) : (
                <Timestamp timestamp={row.lastUpdatedAt} loadedAt={loadedAt} />
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import useConfirmation from '@/src/hooks/confirmation/useConfirmation';
import useAppInfo from '@/src/hooks/useAppInfo';
import useTableAction from '@/src/hooks/useTableAction';
import {
  AssistantConnection,
  disconnectAssistant,
  fetchAssistantConnections,
} from '@/src/services/backend-service';
import { formatDateTime, formatRelativeTime } from '@/src/utils/dates';

/** The AI assistants that the users connected (see AssistantAccessPage), each of which can be disconnected */
export default function AssistantConnections() {
  const { t } = useTranslation();
  const { confirm } = useConfirmation();
  const { data: appInfo } = useAppInfo();
  const connections = useQuery({
    queryKey: ['assistant-connections'],
    queryFn: fetchAssistantConnections,
    enabled: !!appInfo?.mcpUrl,
  });
  const runAction = useTableAction(async () => {
    await connections.refetch();
  });

  const handleDisconnect = async (connection: AssistantConnection) => {
    const isConfirmed = await confirm({
      title: t('assistants.disconnectTitle'),
      message: t('assistants.disconnectMessage', {
        name: connection.clientName,
        id: connection.shortId,
        userName: connection.userName,
      }),
      confirmText: t('assistants.disconnect'),
    });
    if (!isConfirmed) return;
    await runAction(() => disconnectAssistant(connection.id), {
      done: t('assistants.disconnected'),
    });
  };

  if (appInfo && !appInfo.mcpUrl) {
    return <Typography>{t('assistants.turnedOff')}</Typography>;
  }
  return (
    <Stack spacing={1.5} sx={{ overflowWrap: 'anywhere' }}>
      <Box>
        <Button
          variant="outlined"
          onClick={() => void connections.refetch()}
          disabled={connections.isFetching}
        >
          {t('debug.refresh')}
        </Button>
      </Box>
      {connections.isFetching && <LinearProgress />}
      <Typography>{t('assistants.hint')}</Typography>
      {appInfo?.mcpUrl && (
        <Typography>
          {t('assistants.address')}{' '}
          <Box component="span" sx={{ fontFamily: 'monospace' }}>
            {appInfo.mcpUrl}
          </Box>
        </Typography>
      )}
      {connections.error && (
        <Alert severity="error">{connections.error.message}</Alert>
      )}
      {connections.data?.length === 0 && (
        <Typography>{t('assistants.empty')}</Typography>
      )}
      {connections.data?.map((connection) => (
        <Paper
          key={connection.id}
          variant="outlined"
          data-testid="assistant-connection"
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
            p: 1.5,
          }}
        >
          <div>
            <Typography sx={{ fontWeight: 'bold' }}>
              {`${connection.clientName} (${connection.shortId})`}
            </Typography>
            <Typography>
              {t('assistants.user', { userName: connection.userName })}
            </Typography>
            <Typography>
              {connection.canWrite
                ? t('assistants.canWrite')
                : t('assistants.canRead')}
            </Typography>
            <Typography sx={{ color: 'text.secondary' }}>
              {t('assistants.connectedAt', {
                date: formatDateTime(connection.createdAt),
              })}
            </Typography>
            <Typography sx={{ color: 'text.secondary' }}>
              {t('assistants.lastUsedAt', {
                date: formatDateTime(connection.lastUsedAt),
                relative: formatRelativeTime(
                  connection.lastUsedAt,
                  connections.dataUpdatedAt,
                ),
              })}
            </Typography>
          </div>
          <Button
            variant="outlined"
            color="error"
            onClick={() => void handleDisconnect(connection)}
          >
            {t('assistants.disconnect')}
          </Button>
        </Paper>
      ))}
    </Stack>
  );
}

import {
  Alert,
  Box,
  Button,
  LinearProgress,
  List,
  ListItem,
  ListItemText,
  Typography,
} from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { AdministrationOnly } from '@/src/components/AdministrationOnly';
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
export default function AssistantConnectionsPage() {
  const { t } = useTranslation();
  return (
    <Box sx={{ p: 2 }}>
      <Typography variant="h5" component="h1" gutterBottom>
        {t('assistants.title')}
      </Typography>
      <AdministrationOnly>
        <AssistantConnections />
      </AdministrationOnly>
    </Box>
  );
}

function AssistantConnections() {
  const { t } = useTranslation();
  const { confirm } = useConfirmation();
  const { data: appInfo } = useAppInfo();
  const connections = useQuery({
    queryKey: ['assistant-connections'],
    queryFn: fetchAssistantConnections,
  });
  const runAction = useTableAction(async () => {
    await connections.refetch();
  });

  const handleDisconnect = async (connection: AssistantConnection) => {
    const isConfirmed = await confirm({
      title: t('assistants.disconnectTitle', {
        name: connection.clientName,
        id: connection.shortId,
      }),
      message: t('assistants.disconnectMessage'),
      confirmText: t('assistants.disconnect'),
    });
    if (!isConfirmed) return;
    await runAction(() => disconnectAssistant(connection.id), {
      done: t('assistants.disconnected'),
    });
  };

  return (
    <>
      <Typography variant="body2" color="text.secondary">
        {t('assistants.hint')}
      </Typography>
      {appInfo?.mcpUrl && (
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ mt: 1, overflowWrap: 'anywhere' }}
        >
          {t('assistants.connect')}{' '}
          <Box component="span" sx={{ fontFamily: 'monospace' }}>
            {appInfo.mcpUrl}
          </Box>
        </Typography>
      )}
      {connections.isPending && <LinearProgress sx={{ mt: 2 }} />}
      {connections.error && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {connections.error.message}
        </Alert>
      )}
      {connections.data?.length === 0 && (
        <Typography sx={{ mt: 2 }}>{t('assistants.empty')}</Typography>
      )}
      <List>
        {connections.data?.map((connection) => (
          <ListItem
            key={connection.id}
            divider
            disableGutters
            sx={{ gap: 2, justifyContent: 'space-between' }}
          >
            <ListItemText
              sx={{ overflowWrap: 'anywhere' }}
              primary={`${connection.clientName} (${connection.shortId})`}
              slotProps={{ secondary: { component: 'div' } }}
              secondary={
                <>
                  <div>
                    {t('assistants.user', { userName: connection.userName })}
                  </div>
                  <div>
                    {connection.canWrite
                      ? t('assistants.accessWrite')
                      : t('assistants.accessRead')}
                  </div>
                  <div>
                    {t('assistants.connectedAt', {
                      date: formatDateTime(connection.createdAt),
                    })}
                  </div>
                  <div>
                    {t('assistants.lastUsedAt', {
                      date: formatDateTime(connection.lastUsedAt),
                      relative: formatRelativeTime(
                        connection.lastUsedAt,
                        connections.dataUpdatedAt,
                      ),
                    })}
                  </div>
                </>
              }
            />
            <Button
              variant="outlined"
              color="error"
              size="small"
              sx={{ flexShrink: 0 }}
              onClick={() => void handleDisconnect(connection)}
            >
              {t('assistants.disconnect')}
            </Button>
          </ListItem>
        ))}
      </List>
    </>
  );
}

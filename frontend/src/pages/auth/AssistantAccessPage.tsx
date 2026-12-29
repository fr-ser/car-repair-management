import BlockIcon from '@mui/icons-material/Block';
import CheckIcon from '@mui/icons-material/Check';
import {
  Alert,
  Box,
  Button,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Typography,
} from '@mui/material';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';

import {
  allowAssistantAccess,
  fetchAssistantAccessRequest,
} from '@/src/services/backend-service';
import { RequestError } from '@/src/types/errors';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/** Asks the user whether an AI assistant may read the data; assistants open it when the user connects them */
export default function AssistantAccessPage() {
  const { t } = useTranslation();
  const { search } = useLocation();
  const request = useQuery({
    queryKey: ['assistant-access-request', search],
    queryFn: () => fetchAssistantAccessRequest(search),
    retry: false,
  });
  const allow = useMutation({
    mutationFn: () => allowAssistantAccess(search),
    onSuccess: ({ redirectTo }) => window.location.assign(redirectTo),
  });

  const error = allow.error ?? request.error;
  return (
    <Box sx={{ maxWidth: 480, mx: 'auto', px: 2, py: 4 }}>
      <Typography variant="h5" component="h1" gutterBottom>
        {t('assistantAccess.title')}
      </Typography>
      {request.data && (
        <>
          <Typography sx={{ overflowWrap: 'anywhere' }}>
            {t('assistantAccess.request', { name: request.data.clientName })}
          </Typography>
          <List dense>
            <ListItem disableGutters>
              <ListItemIcon sx={{ minWidth: 36 }}>
                <CheckIcon color="success" />
              </ListItemIcon>
              <ListItemText primary={t('assistantAccess.canRead')} />
            </ListItem>
            <ListItem disableGutters>
              <ListItemIcon sx={{ minWidth: 36 }}>
                <BlockIcon color="action" />
              </ListItemIcon>
              <ListItemText primary={t('assistantAccess.cannotChange')} />
            </ListItem>
          </List>
          <Alert severity="warning" sx={{ overflowWrap: 'anywhere' }}>
            {LOCAL_HOSTS.includes(request.data.redirectHost)
              ? t('assistantAccess.recipientLocal')
              : t('assistantAccess.recipient', {
                  host: request.data.redirectHost,
                })}
          </Alert>
          <Box
            sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 3 }}
          >
            <Button href={request.data.cancelUrl}>{t('common.cancel')}</Button>
            <Button
              variant="contained"
              // stays disabled until the browser has left for the assistant
              disabled={allow.isPending || allow.isSuccess}
              onClick={() => allow.mutate()}
            >
              {t('assistantAccess.allow')}
            </Button>
          </Box>
        </>
      )}
      {error && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {error instanceof RequestError && error.status === 400
            ? t('assistantAccess.invalid')
            : error.message}
        </Alert>
      )}
    </Box>
  );
}

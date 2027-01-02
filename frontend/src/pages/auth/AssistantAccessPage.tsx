import BlockIcon from '@mui/icons-material/Block';
import CheckIcon from '@mui/icons-material/Check';
import PersonIcon from '@mui/icons-material/Person';
import {
  Alert,
  Box,
  Button,
  FormControl,
  FormControlLabel,
  FormLabel,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Radio,
  RadioGroup,
  Typography,
} from '@mui/material';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';

import IfPermitted from '@/src/components/IfPermitted';
import {
  allowAssistantAccess,
  fetchAssistantAccessRequest,
} from '@/src/services/backend-service';
import { RequestError } from '@/src/types/errors';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/** Asks the user whether an AI assistant may read the data, and whether it may also change it; assistants open it when the user connects them */
export default function AssistantAccessPage() {
  const { t } = useTranslation();
  const { search } = useLocation();
  const [allowWrite, setAllowWrite] = useState(false);
  const request = useQuery({
    queryKey: ['assistant-access-request', search],
    queryFn: () => fetchAssistantAccessRequest(search),
    retry: false,
  });
  const allow = useMutation({
    mutationFn: () => allowAssistantAccess(search, allowWrite),
    onSuccess: ({ redirectTo }) => window.location.assign(redirectTo),
  });

  const errorText = (error: Error) => {
    const status = error instanceof RequestError ? error.status : undefined;
    if (status === 400) return t('assistantAccess.invalid');
    if (status === 404) return t('assistants.turnedOff');
    return error.message;
  };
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
            <AccessItem icon={<PersonIcon />}>
              {t('assistantAccess.login', { userName: request.data.userName })}
            </AccessItem>
          </List>
          <FormControl sx={{ mt: 1 }}>
            <FormLabel id="assistant-access-label">
              {t('assistantAccess.accessLabel')}
            </FormLabel>
            <RadioGroup
              aria-labelledby="assistant-access-label"
              value={allowWrite ? 'write' : 'read'}
              onChange={(_, value) => setAllowWrite(value === 'write')}
            >
              <FormControlLabel
                value="read"
                control={<Radio />}
                label={t('assistantAccess.accessRead')}
              />
              <IfPermitted permission="data:edit">
                <FormControlLabel
                  value="write"
                  control={<Radio />}
                  label={t('assistantAccess.accessWrite')}
                />
              </IfPermitted>
            </RadioGroup>
          </FormControl>
          <List dense>
            <AccessItem icon={<CheckIcon color="success" />}>
              {t('assistantAccess.canRead')}
            </AccessItem>
            {allowWrite && (
              <AccessItem icon={<CheckIcon color="success" />}>
                {t('assistantAccess.canChange')}
              </AccessItem>
            )}
            <AccessItem icon={<BlockIcon color="action" />}>
              {allowWrite
                ? t('assistantAccess.cannotDelete')
                : t('assistantAccess.cannotChange')}
            </AccessItem>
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
          {errorText(error)}
        </Alert>
      )}
    </Box>
  );
}

function AccessItem({ icon, children }: { icon: ReactNode; children: string }) {
  return (
    <ListItem disableGutters>
      <ListItemIcon sx={{ minWidth: 36 }}>{icon}</ListItemIcon>
      <ListItemText primary={children} sx={{ overflowWrap: 'anywhere' }} />
    </ListItem>
  );
}

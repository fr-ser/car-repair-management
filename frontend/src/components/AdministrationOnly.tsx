import Alert from '@mui/material/Alert';
import LinearProgress from '@mui/material/LinearProgress';
import { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import useCurrentUser from '@/src/hooks/useCurrentUser';

/** Shows its content only to the administration, and a note to everyone else (the backend also refuses them) */
export function AdministrationOnly({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { data: currentUser, error } = useCurrentUser();

  if (error) return <Alert severity="error">{error.message}</Alert>;
  if (!currentUser) return <LinearProgress />;
  if (!currentUser.permissions.includes('debug')) {
    return <Alert severity="info">{t('common.administrationOnly')}</Alert>;
  }
  return children;
}

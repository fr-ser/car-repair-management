import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { Alert, Avatar, Box, Button, TextField } from '@mui/material';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';

import useForwardToPublicUrl from '@/src/hooks/useForwardToPublicUrl';
import { signIn } from '@/src/services/backend-service';
import { isForwardedLogin, pageAfterLogin } from '@/src/utils/loginRedirect';

export default function LoginPage() {
  const { t } = useTranslation();
  const [userName, setUserName] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginError, setLoginError] = useState('');
  const navigate = useNavigate();
  const { search } = useLocation();
  useForwardToPublicUrl();

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setLoginError('');

    try {
      await signIn(userName, password);
      // replaces the login page, so the back button does not lead to it again
      navigate(pageAfterLogin(search), { replace: true });
    } catch {
      setLoginError(t('login.failed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Box
      sx={{
        marginTop: 8,
        padding: 4,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
      }}
    >
      <Avatar sx={{ m: 1, bgcolor: 'primary.main' }}>
        {' '}
        <LockOutlinedIcon />{' '}
      </Avatar>
      {isForwardedLogin(search) && (
        <Alert severity="info" sx={{ my: 1, maxWidth: 400 }}>
          {t('login.forwarded', { host: window.location.hostname })}
        </Alert>
      )}
      <Box sx={{ mt: 1 }}>
        <TextField
          fullWidth
          id="user-name"
          label={t('login.userName')}
          autoFocus
          value={userName}
          onChange={(e) => setUserName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
        />
        <TextField
          margin="normal"
          fullWidth
          label={t('login.password')}
          type="password"
          id="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
        />
        <Button
          onClick={handleSubmit}
          fullWidth
          variant="contained"
          sx={{ mt: 3 }}
          disabled={isSubmitting}
          data-testid="login-button"
        >
          {isSubmitting ? t('login.submitting') : t('login.submit')}
        </Button>

        {loginError && (
          <Alert severity="error" sx={{ mt: 2, width: '100%' }}>
            {loginError}
          </Alert>
        )}
      </Box>
    </Box>
  );
}

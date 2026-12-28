import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Paper from '@mui/material/Paper';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { Outlet } from 'react-router-dom';

import { ForwardedHint } from './components/ForwardedHint.tsx';
import MenuBar from './components/MenuBar.tsx';
import { PublicUrlHint } from './components/PublicUrlHint.tsx';
import useReportDevice from './hooks/useReportDevice.ts';
import { localeSettings } from './i18n/locale.ts';
import { useLanguage } from './i18n/useLanguage.ts';

export default function App() {
  const language = useLanguage();
  useReportDevice();
  return (
    <Box
      sx={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <MenuBar />
      <PublicUrlHint />
      <ForwardedHint />
      <Box sx={{ overflow: 'auto' }}>
        <Container maxWidth="lg">
          <Paper sx={{ borderRadius: 0, mb: 1 }}>
            <LocalizationProvider
              dateAdapter={AdapterDayjs}
              adapterLocale={localeSettings(language).dayjs}
            >
              <Outlet />
            </LocalizationProvider>
          </Paper>
        </Container>
      </Box>
    </Box>
  );
}

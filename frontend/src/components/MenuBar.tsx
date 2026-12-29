import {
  Article as ArticleIcon,
  Assignment as AssignmentIcon,
  BarChart as BarChartIcon,
  BugReport as BugReportIcon,
  DirectionsCar as CarIcon,
  Description as DescriptionIcon,
  Logout as LogoutIcon,
  Menu as MenuIcon,
  People as PeopleIcon,
  SmartToy as SmartToyIcon,
} from '@mui/icons-material';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Toolbar from '@mui/material/Toolbar';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';

import useAppInfo from '@/src/hooks/useAppInfo';
import useCurrentUser from '@/src/hooks/useCurrentUser';
import { signOut } from '@/src/services/backend-service';

export default function MenuBar() {
  const { t } = useTranslation();
  const redirect = useNavigate();

  // derived from the router, so it also follows redirects, links and browser navigation
  const { pathname } = useLocation();
  const isActive = (link: string) =>
    pathname === link || pathname.startsWith(`${link}/`);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const { data: currentUser } = useCurrentUser();
  const { data: appInfo } = useAppInfo();
  // only the administration may use the debug page and the one of the AI assistants
  const isAdministration = currentUser?.role === 'administration';
  const showAssistants = isAdministration && !!appInfo?.mcpUrl;

  const navigationItems = [
    { label: t('menu.clients'), icon: <PeopleIcon />, link: '/clients' },
    { label: t('menu.cars'), icon: <CarIcon />, link: '/cars' },
    {
      label: t('menu.orders'),
      icon: <DescriptionIcon />,
      link: '/orders',
    },
    {
      label: t('menu.overview'),
      icon: <BarChartIcon />,
      link: '/overview',
    },
    {
      label: t('menu.documents'),
      icon: <AssignmentIcon />,
      link: '/documents',
    },
    {
      label: t('menu.articles'),
      icon: <ArticleIcon />,
      link: '/articles',
    },
    ...(isAdministration
      ? [{ label: t('menu.debug'), icon: <BugReportIcon />, link: '/debug' }]
      : []),
  ];

  // rarely needed, so it is only an icon in the bar and the last item of the drawer
  const assistantsItem = {
    label: t('menu.assistants'),
    icon: <SmartToyIcon />,
    link: '/assistants',
  };
  const drawerItems = showAssistants
    ? [...navigationItems, assistantsItem]
    : navigationItems;

  const navigate = (link: string) => {
    redirect(link);
    setDrawerOpen(false);
  };

  return (
    <>
      <AppBar
        position="relative"
        elevation={1}
        sx={{ bgcolor: 'background.paper', color: 'text.primary' }}
      >
        <Toolbar>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <IconButton
              sx={{ display: { md: 'none' } }}
              onClick={() => setDrawerOpen(true)}
            >
              <MenuIcon />
            </IconButton>
            <Typography variant="h6">{t('app.title')}</Typography>
          </Box>
          <Box sx={{ flexGrow: 1 }} />

          <Box sx={{ display: { xs: 'none', md: 'flex' }, gap: 1 }}>
            {navigationItems.map((item) => (
              <Button
                key={item.link}
                startIcon={item.icon}
                variant={isActive(item.link) ? 'contained' : 'text'}
                size="small"
                onClick={() => navigate(item.link)}
                sx={{
                  color: isActive(item.link)
                    ? 'primary.contrastText'
                    : 'text.secondary',
                  '&:hover': {
                    bgcolor: isActive(item.link)
                      ? 'primary.dark'
                      : 'action.hover',
                  },
                }}
              >
                {item.label}
              </Button>
            ))}
          </Box>
          {showAssistants && (
            <Tooltip title={assistantsItem.label}>
              <IconButton
                aria-label={assistantsItem.label}
                size="small"
                onClick={() => navigate(assistantsItem.link)}
                sx={{
                  display: { xs: 'none', md: 'inline-flex' },
                  ml: 1,
                  color: isActive(assistantsItem.link)
                    ? 'primary.main'
                    : 'text.disabled',
                }}
              >
                <SmartToyIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          {/* Signing out is rare, so it is only a small, faded icon at the far end (on all screen sizes) */}
          <Tooltip title={t('menu.signOut')}>
            <IconButton
              aria-label={t('menu.signOut')}
              size="small"
              onClick={signOut}
              sx={{ ml: 1, color: 'text.disabled' }}
            >
              <LogoutIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Toolbar>
      </AppBar>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        sx={{ display: { md: 'none' } }}
      >
        <List sx={{ width: 220, pt: 1 }}>
          {drawerItems.map((item) => (
            <ListItem key={item.link} disablePadding>
              <ListItemButton
                selected={isActive(item.link)}
                onClick={() => navigate(item.link)}
              >
                <ListItemIcon>{item.icon}</ListItemIcon>
                <ListItemText primary={item.label} />
              </ListItemButton>
            </ListItem>
          ))}
        </List>
      </Drawer>
    </>
  );
}

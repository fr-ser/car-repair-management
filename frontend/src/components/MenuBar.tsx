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
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import * as React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { fetchCurrentUser, signOut } from '@/src/services/backend-service';

export default function MenuBar() {
  const [queryClient] = React.useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      <MenuBarContent />
    </QueryClientProvider>
  );
}

function MenuBarContent() {
  const redirect = useNavigate();

  // derived from the router, so it also follows redirects, links and browser navigation
  const { pathname } = useLocation();
  const isActive = (link: string) =>
    pathname === link || pathname.startsWith(`${link}/`);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  // not on the login page, where the request would fail and redirect to it again;
  // after the login it is fetched anew, as the user may have changed
  const { data: currentUser } = useQuery({
    queryKey: ['current-user'],
    queryFn: fetchCurrentUser,
    enabled: pathname !== '/login',
  });
  // only the administration may use the debug page
  const showDebug = currentUser?.role === 'administration';

  const navigationItems = [
    { label: 'Kunden', icon: <PeopleIcon />, link: '/clients' },
    { label: 'Autos', icon: <CarIcon />, link: '/cars' },
    {
      label: 'Aufträge',
      icon: <DescriptionIcon />,
      link: '/orders',
    },
    {
      label: 'Übersicht',
      icon: <BarChartIcon />,
      link: '/overview',
    },
    {
      label: 'Dokumente',
      icon: <AssignmentIcon />,
      link: '/documents',
    },
    {
      label: 'Artikel',
      icon: <ArticleIcon />,
      link: '/articles',
    },
    ...(showDebug
      ? [{ label: 'Debug', icon: <BugReportIcon />, link: '/debug' }]
      : []),
  ];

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
            <Typography variant="h6">Web-Verwaltung v2</Typography>
          </Box>
          <Box sx={{ flexGrow: 1 }} />

          <Box sx={{ display: { xs: 'none', md: 'flex' }, gap: 1 }}>
            {navigationItems.map((item) => (
              <Button
                key={item.label}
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
          {/* Signing out is rare, so it is only a small, faded icon at the far end (on all screen sizes) */}
          <Tooltip title="Abmelden">
            <IconButton
              aria-label="Abmelden"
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
          {navigationItems.map((item) => (
            <ListItem key={item.label} disablePadding>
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

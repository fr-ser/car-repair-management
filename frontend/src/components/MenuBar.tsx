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
import Typography from '@mui/material/Typography';
import * as React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { signOut } from '@/src/services/backend-service';

// Two clicks or taps on the title within this window show (or hide) the hidden debug page in the navigation.
// Counted manually because mobile browsers do not reliably fire `dblclick` on a double tap.
const DOUBLE_CLICK_MS = 500;

export default function MenuBar() {
  const redirect = useNavigate();

  // derived from the router, so it also follows redirects, links and browser navigation
  const { pathname } = useLocation();
  const isActive = (link: string) =>
    pathname === link || pathname.startsWith(`${link}/`);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [showDebug, setShowDebug] = React.useState(pathname === '/debug');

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

  const lastTitleClickRef = React.useRef(-Infinity);
  const onTitleClick = () => {
    const now = Date.now();
    if (now - lastTitleClickRef.current < DOUBLE_CLICK_MS) {
      lastTitleClickRef.current = -Infinity;
      setShowDebug((current) => !current);
    } else {
      lastTitleClickRef.current = now;
    }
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
            <Typography
              variant="h6"
              onClick={onTitleClick}
              // prevent double-tap zoom and text selection on the hidden debug trigger
              sx={{ userSelect: 'none', touchAction: 'manipulation' }}
            >
              Web-Verwaltung v2
            </Typography>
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
            <Button
              startIcon={<LogoutIcon />}
              size="small"
              onClick={signOut}
              sx={{ color: 'text.secondary' }}
            >
              Abmelden
            </Button>
          </Box>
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
          <ListItem disablePadding>
            <ListItemButton onClick={signOut}>
              <ListItemIcon>
                <LogoutIcon />
              </ListItemIcon>
              <ListItemText primary="Abmelden" />
            </ListItemButton>
          </ListItem>
        </List>
      </Drawer>
    </>
  );
}

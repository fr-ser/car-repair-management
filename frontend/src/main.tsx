import '@fontsource/roboto/300.css';
import '@fontsource/roboto/400.css';
import '@fontsource/roboto/500.css';
import '@fontsource/roboto/700.css';
import CssBaseline from '@mui/material/CssBaseline';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Navigate,
  RouterProvider,
  createBrowserRouter,
} from 'react-router-dom';

import App from './App.tsx';
import { LocalizedThemeProvider } from './components/LocalizedThemeProvider.tsx';
import './globals.css';
import { ConfirmationProvider } from './hooks/confirmation/ConfirmationProvider.tsx';
import { NotificationProvider } from './hooks/notification/NotificationProvider.tsx';
import './i18n/index.ts';
import ArticleListPage from './pages/articles/ArticleListPage.tsx';
import AssistantConnectionsPage from './pages/assistants/AssistantConnectionsPage.tsx';
import AssistantAccessPage from './pages/auth/AssistantAccessPage.tsx';
import LoginPage from './pages/auth/LoginPage.tsx';
import CarListPage from './pages/cars/CarListPage.tsx';
import ClientListPage from './pages/clients/ClientListPage.tsx';
import DebugPage from './pages/debug/DebugPage.tsx';
import DocumentDetailPage from './pages/documents/DocumentDetailPage.tsx';
import DocumentListPage from './pages/documents/DocumentListPage.tsx';
import OrderListPage from './pages/orders/OrderListPage.tsx';
import OverviewPage from './pages/overview/OverviewPage.tsx';
import { SignedOutError } from './types/errors.ts';
import { removeExpiredDrafts } from './utils/drafts.ts';

const router = createBrowserRouter([
  {
    path: '/',
    element: <App />,
    children: [
      { index: true, element: <Navigate to="/documents" replace /> },
      { path: '/clients', element: <ClientListPage /> },
      { path: '/clients/:id', element: <ClientListPage /> },
      { path: '/cars', element: <CarListPage /> },
      { path: '/cars/:id', element: <CarListPage /> },
      { path: '/orders', element: <OrderListPage /> },
      { path: '/orders/:id', element: <OrderListPage /> },
      { path: '/overview', element: <OverviewPage /> },
      { path: '/documents', element: <DocumentListPage /> },
      { path: '/documents/:id', element: <DocumentDetailPage /> },
      { path: '/articles', element: <ArticleListPage /> },
      { path: '/login', element: <LoginPage /> },
      // the authorization endpoint in the OAuth metadata of the backend
      { path: '/oauth/authorize', element: <AssistantAccessPage /> },
      { path: '/debug', element: <DebugPage /> },
      { path: '/assistants', element: <AssistantConnectionsPage /> },
    ],
  },
]);

// one cache for the whole app, so a change on one page also refreshes the data of the others;
// signing out loads the page anew, which drops the data of the previous user
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // data no page shows any more is dropped after 15 seconds (default: 5 minutes), so going
      // back to a page shortly after shows its data right away, while it is fetched anew
      gcTime: 15_000,
      // three retries as by default, except without a login: each one would redirect to the login page again
      retry: (failureCount, error) =>
        !(error instanceof SignedOutError) && failureCount < 3,
    },
  },
});

removeExpiredDrafts();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LocalizedThemeProvider>
      <CssBaseline enableColorScheme />
      <NotificationProvider>
        <ConfirmationProvider>
          <QueryClientProvider client={queryClient}>
            <RouterProvider router={router} />
          </QueryClientProvider>
        </ConfirmationProvider>
      </NotificationProvider>
    </LocalizedThemeProvider>
  </StrictMode>,
);

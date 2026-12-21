import Box from '@mui/material/Box';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { NotInvoicedOrdersTable } from './components/NotInvoicedOrdersTable';

const queryClient = new QueryClient();

export default function OverviewPage() {
  const { t } = useTranslation();
  const [selectedReport, setSelectedReport] = useState('not-invoiced-orders');

  return (
    <Box>
      <QueryClientProvider client={queryClient}>
        <Tabs
          value={selectedReport}
          onChange={(_e, value: string) => setSelectedReport(value)}
          sx={{ mb: 2 }}
        >
          <Tab
            label={t('overview.notInvoicedOrders')}
            value="not-invoiced-orders"
          />
        </Tabs>
        {selectedReport === 'not-invoiced-orders' && (
          <>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              {t('overview.notInvoicedOrdersHint')}
            </Typography>
            <NotInvoicedOrdersTable />
          </>
        )}
      </QueryClientProvider>
    </Box>
  );
}

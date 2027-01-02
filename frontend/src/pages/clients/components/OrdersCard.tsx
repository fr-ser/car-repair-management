import {
  Add as AddIcon,
  OpenInNew as OpenInNewIcon,
  Receipt as ReceiptIcon,
} from '@mui/icons-material';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import IfPermitted from '@/src/components/IfPermitted';
import * as apiService from '@/src/services/backend-service';
import {
  cardHeaderButtonsStyles,
  wrappingCardHeaderStyles,
} from '@/src/utils/cardStyles';
import { NEW_ENTITY_ID } from '@/src/utils/routes';

type OrdersCardProps =
  | { clientId: number; carId?: never; ownerId?: never }
  | { carId: number; ownerId?: number | null; clientId?: never };

export default function OrdersCard({
  clientId,
  carId,
  ownerId,
}: OrdersCardProps) {
  const { t } = useTranslation();
  const { data, isLoading } = useQuery({
    queryKey: ['orders', 'preview', { clientId, carId }],
    queryFn: () => apiService.fetchOrders(0, 5, '', clientId, carId),
  });

  const orders = data?.data ?? [];
  const totalOrders = data?.meta.totalItems ?? 0;
  const hiddenCount = totalOrders - orders.length;
  const allOrdersHref = clientId
    ? `/orders?clientId=${clientId}`
    : `/orders?carId=${carId}`;

  const newOrderParams = new URLSearchParams();
  if (carId != null) newOrderParams.set('carId', String(carId));
  const newOrderClientId = clientId ?? ownerId;
  if (newOrderClientId != null) {
    newOrderParams.set('clientId', String(newOrderClientId));
  }

  return (
    <Card elevation={2}>
      <CardHeader
        title={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <ReceiptIcon />
            <Typography variant="h6" component="h3" sx={{ fontWeight: 500 }}>
              {t('clients.orders.title')}
            </Typography>
          </Box>
        }
        action={
          <Box sx={cardHeaderButtonsStyles}>
            <Button
              component="a"
              href={allOrdersHref}
              target="_blank"
              rel="noopener noreferrer"
              variant="contained"
              color="secondary"
              startIcon={<ReceiptIcon />}
              size="small"
            >
              {t('clients.orders.showAll')}
            </Button>
            {/* in a new tab like the other links, so unsaved changes in this dialog are kept */}
            <IfPermitted permission="data:edit">
              <Button
                component="a"
                href={`/orders/${NEW_ENTITY_ID}?${newOrderParams}`}
                target="_blank"
                rel="noopener noreferrer"
                variant="contained"
                color="secondary"
                startIcon={<AddIcon />}
                size="small"
                data-testid="button-orders-card-create"
              >
                {t('orders.create')}
              </Button>
            </IfPermitted>
          </Box>
        }
        sx={wrappingCardHeaderStyles}
      />
      <CardContent sx={{ pt: 0, '&:last-child': { pb: 1 } }}>
        {isLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 2 }}>
            <CircularProgress size={24} />
          </Box>
        ) : orders.length === 0 ? (
          <Typography
            variant="body2"
            sx={{
              color: 'text.secondary',
              py: 2,
              textAlign: 'center',
            }}
          >
            {t('clients.orders.none')}
          </Typography>
        ) : (
          <Box>
            {orders.map((order, i) => (
              <Box key={order.id}>
                {i > 0 && <Divider />}
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    py: 0.75,
                    px: 0.5,
                  }}
                >
                  <Typography
                    variant="caption"
                    sx={{
                      fontWeight: 600,
                      minWidth: 36,
                      fontFamily: 'monospace',
                    }}
                  >
                    {order.orderNumber}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{
                      flex: 1,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {order.title}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{
                      color: 'text.disabled',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {order.orderDate}
                  </Typography>
                  <Tooltip title={t('common.openInNewTab')}>
                    <IconButton
                      component="a"
                      href={`/orders/${order.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      size="small"
                      sx={{ p: 0.25, color: 'action.active' }}
                    >
                      <OpenInNewIcon sx={{ fontSize: 14 }} />
                    </IconButton>
                  </Tooltip>
                </Box>
              </Box>
            ))}
          </Box>
        )}
        {hiddenCount > 0 && (
          <>
            <Divider />
            <Typography
              component="a"
              href={allOrdersHref}
              target="_blank"
              rel="noopener noreferrer"
              variant="caption"
              sx={{
                color: 'text.secondary',
                display: 'block',
                textAlign: 'center',
                py: 0.75,
                textDecoration: 'none',
                '&:hover': { textDecoration: 'underline' },
              }}
            >
              {t('clients.orders.more', { count: hiddenCount })}
            </Typography>
          </>
        )}
      </CardContent>
    </Card>
  );
}

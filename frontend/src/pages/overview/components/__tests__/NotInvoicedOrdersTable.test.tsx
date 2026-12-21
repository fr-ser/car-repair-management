import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import * as apiClient from '@/src/services/backend-service';

import { NotInvoicedOrdersTable } from '../NotInvoicedOrdersTable';

vi.mock('@/src/hooks/notification/useNotification', () => ({
  default: () => ({ showNotification: vi.fn() }),
}));
vi.mock('@/src/services/backend-service', () => ({
  fetchNotInvoicedOrders: vi.fn(),
}));

function order(id: number, title: string) {
  return {
    id,
    title,
    orderNumber: `Auf${id}`,
    orderDate: '2026-03-17',
    carId: 1,
    clientId: 1,
    car: { carNumber: 'A1', licensePlate: 'TEST 1' },
    client: {
      clientNumber: 'K1',
      firstName: 'Alex',
      lastName: 'Smith',
      company: null,
    },
  };
}

function page(orders: ReturnType<typeof order>[]) {
  return { data: orders, meta: { totalItems: orders.length } };
}

describe('NotInvoicedOrdersTable', () => {
  it('hides the orders with an offer once the checkbox is ticked', async () => {
    const fetchOrders = vi.mocked(apiClient.fetchNotInvoicedOrders);
    fetchOrders.mockImplementation((_page, _limit, _search, withoutOffer) =>
      Promise.resolve(
        page(
          withoutOffer
            ? [order(1, 'Without offer')]
            : [order(1, 'Without offer'), order(2, 'With offer')],
        ) as never,
      ),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <NotInvoicedOrdersTable />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('With offer')).toBeInTheDocument();
    expect(fetchOrders).toHaveBeenLastCalledWith(0, 10, '', false);

    fireEvent.click(
      screen.getByRole('checkbox', {
        name: 'Aufträge mit Kostenvoranschlag ausblenden',
      }),
    );

    await waitFor(() => {
      expect(screen.queryByText('With offer')).not.toBeInTheDocument();
    });
    expect(fetchOrders).toHaveBeenLastCalledWith(0, 10, '', true);
    expect(screen.getByText('Without offer')).toBeInTheDocument();
  });
});

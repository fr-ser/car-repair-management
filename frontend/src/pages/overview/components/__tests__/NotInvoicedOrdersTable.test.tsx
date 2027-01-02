import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import useCurrentUser from '@/src/hooks/useCurrentUser';
import * as apiClient from '@/src/services/backend-service';

import { NotInvoicedOrdersTable } from '../NotInvoicedOrdersTable';

const confirm = vi.fn();
vi.mock('@/src/hooks/confirmation/useConfirmation', () => ({
  default: () => ({ confirm }),
}));
vi.mock('@/src/hooks/notification/useNotification', () => ({
  default: () => ({ showNotification: vi.fn() }),
}));
vi.mock('@/src/hooks/useCurrentUser', () => ({
  default: vi.fn(() => ({ data: undefined })),
}));
vi.mock('@/src/services/backend-service', () => ({
  fetchNotInvoicedOrders: vi.fn(),
  updateOrder: vi.fn(() => Promise.resolve({})),
  deleteOrder: vi.fn(() => Promise.resolve({})),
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

function renderTable() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <NotInvoicedOrdersTable />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('NotInvoicedOrdersTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useCurrentUser).mockReturnValue({
      data: undefined,
    } as ReturnType<typeof useCurrentUser>);
  });

  it('hides the orders with an offer once the checkbox is ticked', async () => {
    const fetchOrders = vi.mocked(apiClient.fetchNotInvoicedOrders);
    let resolveFiltered!: () => void;
    fetchOrders.mockImplementation((_page, _limit, _search, withoutOffer) =>
      withoutOffer
        ? new Promise((resolve) => {
            resolveFiltered = () =>
              resolve(page([order(1, 'Without offer')]) as never);
          })
        : Promise.resolve(
            page([order(1, 'Without offer'), order(2, 'With offer')]) as never,
          ),
    );
    renderTable();

    expect(await screen.findByText('With offer')).toBeInTheDocument();
    expect(fetchOrders).toHaveBeenLastCalledWith(0, 10, '', false);

    fireEvent.click(
      screen.getByRole('checkbox', {
        name: 'Aufträge mit Kostenvoranschlag ausblenden',
      }),
    );

    // the rows of the other filter are not shown while the new ones load
    expect(await screen.findByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByText('With offer')).not.toBeInTheDocument();
    expect(fetchOrders).toHaveBeenLastCalledWith(0, 10, '', true);

    resolveFiltered();
    expect(await screen.findByText('Without offer')).toBeInTheDocument();
    expect(screen.queryByText('With offer')).not.toBeInTheDocument();
  });

  it('offers only the actions that the user may use', async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { userName: 'user', permissions: ['data:edit'] },
    } as ReturnType<typeof useCurrentUser>);
    vi.mocked(apiClient.fetchNotInvoicedOrders).mockResolvedValue(
      page([order(1, 'Brake job')]) as never,
    );
    renderTable();

    expect(await screen.findByTestId('button-order-cancel-1')).toBeVisible();
    expect(screen.queryByTestId('button-order-delete-1')).toBeNull();
  });

  it('marks an order as cancelled after the confirmation', async () => {
    vi.mocked(apiClient.fetchNotInvoicedOrders).mockResolvedValue(
      page([order(1, 'Brake job')]) as never,
    );
    confirm.mockResolvedValue(true);
    renderTable();

    fireEvent.click(await screen.findByTestId('button-order-cancel-1'));

    await waitFor(() => {
      expect(apiClient.updateOrder).toHaveBeenCalledWith(1, {
        status: 'cancelled',
      });
    });
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining('"Brake job"'),
      }),
    );
    await waitFor(() => {
      expect(apiClient.fetchNotInvoicedOrders).toHaveBeenCalledTimes(2);
    });
  });

  it('deletes an order after the confirmation', async () => {
    vi.mocked(apiClient.fetchNotInvoicedOrders).mockResolvedValue(
      page([order(1, 'Brake job')]) as never,
    );
    confirm.mockResolvedValue(true);
    renderTable();

    fireEvent.click(await screen.findByTestId('button-order-delete-1'));

    await waitFor(() => {
      expect(apiClient.deleteOrder).toHaveBeenCalledWith(1);
    });
    await waitFor(() => {
      expect(apiClient.fetchNotInvoicedOrders).toHaveBeenCalledTimes(2);
    });
  });

  it('changes nothing when the confirmation is declined', async () => {
    vi.mocked(apiClient.fetchNotInvoicedOrders).mockResolvedValue(
      page([order(1, 'Brake job')]) as never,
    );
    confirm.mockResolvedValue(false);
    renderTable();

    fireEvent.click(await screen.findByTestId('button-order-cancel-1'));
    fireEvent.click(screen.getByTestId('button-order-delete-1'));

    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(2));
    expect(apiClient.updateOrder).not.toHaveBeenCalled();
    expect(apiClient.deleteOrder).not.toHaveBeenCalled();
  });
});

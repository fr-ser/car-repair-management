import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { ConfirmationProvider } from '@/src/hooks/confirmation/ConfirmationProvider';
import * as apiService from '@/src/services/backend-service';
import { BackendOrderWithPositions } from '@/src/types/backend-contracts';

import OrderDetailsModal from '../OrderDetailsModal';

vi.mock('@/src/hooks/notification/useNotification', () => ({
  default: () => ({ showNotification: vi.fn() }),
}));
vi.mock('@/src/services/backend-service', () => ({
  fetchCurrentUser: vi.fn(() => new Promise(() => {})),
  fetchOrder: vi.fn(),
  fetchCar: vi.fn(() => new Promise(() => {})),
  fetchCars: vi.fn(() => new Promise(() => {})),
  fetchClient: vi.fn(() => new Promise(() => {})),
  fetchClients: vi.fn(() => new Promise(() => {})),
  fetchDocumentsByOrder: vi.fn(() => Promise.resolve([])),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

const SAVE_BUTTON_IDS = [
  'button-order-save',
  'button-order-save-as-offer',
  'button-order-save-as-invoice',
];

describe('OrderDetailsModal', () => {
  // A click while the order loads would save the still empty form
  it('disables the save buttons until the order is loaded', async () => {
    const order = deferred<BackendOrderWithPositions>();
    vi.mocked(apiService.fetchOrder).mockReturnValue(order.promise);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <LocalizationProvider dateAdapter={AdapterDayjs}>
          <ConfirmationProvider>
            <MemoryRouter>
              <OrderDetailsModal
                selectedOrderId={4}
                isOpen
                onClose={vi.fn()}
                onCreated={vi.fn()}
              />
            </MemoryRouter>
          </ConfirmationProvider>
        </LocalizationProvider>
      </QueryClientProvider>,
    );

    for (const id of SAVE_BUTTON_IDS) {
      expect(screen.getByTestId(id)).toBeDisabled();
    }

    order.resolve({
      id: 4,
      orderNumber: 'Auf4',
      title: 'Inspection',
      orderDate: '2026-03-17',
      status: 'in_progress',
      carId: 1,
      clientId: 1,
      positions: [],
      car: { carNumber: 'A1', licensePlate: 'TEST 1' },
      client: { clientNumber: 'K1', firstName: 'Alex', lastName: 'Smith' },
    } as unknown as BackendOrderWithPositions);

    expect(await screen.findByDisplayValue('Inspection')).toBeInTheDocument();
    for (const id of SAVE_BUTTON_IDS) {
      expect(screen.getByTestId(id)).toBeEnabled();
    }
  });
});

import { fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ConfirmationProvider } from '@/src/hooks/confirmation/ConfirmationProvider';
import { NotificationProvider } from '@/src/hooks/notification/NotificationProvider';
import {
  UserRole,
  disconnectAssistant,
  fetchAppInfo,
  fetchAssistantConnections,
  fetchCurrentUser,
} from '@/src/services/backend-service';
import renderWithQueryClient from '@/src/test-helpers/renderWithQueryClient';

import AssistantConnectionsPage from '../AssistantConnectionsPage';

vi.mock('@/src/services/backend-service');

const connection = {
  id: '3f2a91c4-0000-4000-8000-000000000000',
  shortId: '3f2a91c4',
  clientName: 'Claude',
  userName: 'workshop',
  canWrite: false,
  createdAt: '2026-12-01T10:00:00.000Z',
  lastUsedAt: '2026-12-02T10:00:00.000Z',
};

function renderPage(role: UserRole = 'administration') {
  vi.mocked(fetchCurrentUser).mockResolvedValue({ userName: 'someone', role });
  renderWithQueryClient(
    <MemoryRouter initialEntries={['/assistants']}>
      <NotificationProvider>
        <ConfirmationProvider>
          <AssistantConnectionsPage />
        </ConfirmationProvider>
      </NotificationProvider>
    </MemoryRouter>,
  );
}

describe('AssistantConnectionsPage', () => {
  beforeEach(() => {
    vi.mocked(fetchAppInfo).mockResolvedValue({
      publicUrl: null,
      mcpUrl: 'https://example.com/api/mcp',
    });
    vi.mocked(fetchAssistantConnections).mockResolvedValue([connection]);
  });

  it('shows the connected assistants and the address for new ones', async () => {
    renderPage();

    expect(await screen.findByText('Claude (3f2a91c4)')).toBeInTheDocument();
    expect(screen.getByText('Verbunden: 01.12.2026, 11:00')).toBeVisible();
    expect(
      await screen.findByText('https://example.com/api/mcp'),
    ).toBeInTheDocument();
    expect(screen.getByText('Login: workshop')).toBeInTheDocument();
    expect(screen.getByText('Zugriff: nur lesen')).toBeInTheDocument();
  });

  it('shows which assistants may change data', async () => {
    vi.mocked(fetchAssistantConnections).mockResolvedValue([
      { ...connection, canWrite: true },
    ]);
    renderPage();
    expect(
      await screen.findByText('Zugriff: lesen und ändern'),
    ).toBeInTheDocument();
  });

  it.each(['user', 'readonly'] as const)(
    'does not show the assistants to the role %s',
    async (role) => {
      renderPage(role);
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'nur für die Administration',
      );
      expect(fetchAssistantConnections).not.toHaveBeenCalled();
    },
  );

  it('disconnects an assistant after a confirmation', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Trennen' }));
    expect(
      await screen.findByText('„Claude“ (3f2a91c4) trennen'),
    ).toBeVisible();
    expect(disconnectAssistant).not.toHaveBeenCalled();

    vi.mocked(fetchAssistantConnections).mockResolvedValue([]);
    fireEvent.click(screen.getByTestId('confirm-dialog-button-confirm'));

    expect(
      await screen.findByText('Es ist kein Assistent verbunden.'),
    ).toBeInTheDocument();
    expect(disconnectAssistant).toHaveBeenCalledWith(connection.id);
  });

  it('keeps the assistant when the user cancels', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Trennen' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Abbrechen' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(disconnectAssistant).not.toHaveBeenCalled();
  });
});

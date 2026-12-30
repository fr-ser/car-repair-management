import { fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ConfirmationProvider } from '@/src/hooks/confirmation/ConfirmationProvider';
import { NotificationProvider } from '@/src/hooks/notification/NotificationProvider';
import {
  disconnectAssistant,
  fetchAppInfo,
  fetchAssistantConnections,
} from '@/src/services/backend-service';
import renderWithQueryClient from '@/src/test-helpers/renderWithQueryClient';

import AssistantConnections from '../AssistantConnections';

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

function renderConnections() {
  renderWithQueryClient(
    <MemoryRouter initialEntries={['/debug']}>
      <NotificationProvider>
        <ConfirmationProvider>
          <AssistantConnections />
        </ConfirmationProvider>
      </NotificationProvider>
    </MemoryRouter>,
  );
}

describe('AssistantConnections', () => {
  beforeEach(() => {
    vi.mocked(fetchAppInfo).mockResolvedValue({
      publicUrl: null,
      mcpUrl: 'https://example.com/api/mcp',
    });
    vi.mocked(fetchAssistantConnections).mockResolvedValue([connection]);
  });

  it('shows the connected assistants and the address for new ones', async () => {
    renderConnections();

    expect(await screen.findByText('Claude (3f2a91c4)')).toBeInTheDocument();
    expect(screen.getByText('Verbunden: 01.12.2026, 11:00')).toBeVisible();
    expect(
      await screen.findByText('https://example.com/api/mcp'),
    ).toBeInTheDocument();
    expect(screen.getByText('Benutzer: workshop')).toBeInTheDocument();
    expect(screen.getByText('Zugriff: nur lesen')).toBeInTheDocument();
  });

  it('shows which assistants may change data', async () => {
    vi.mocked(fetchAssistantConnections).mockResolvedValue([
      { ...connection, canWrite: true },
    ]);
    renderConnections();
    expect(
      await screen.findByText('Zugriff: lesen und ändern'),
    ).toBeInTheDocument();
  });

  it('says that the access for assistants is turned off', async () => {
    vi.mocked(fetchAppInfo).mockResolvedValue({
      publicUrl: null,
      mcpUrl: null,
    });
    renderConnections();

    expect(
      await screen.findByText(
        'Der Zugriff für KI-Assistenten ist ausgeschaltet.',
      ),
    ).toBeVisible();
    expect(fetchAssistantConnections).not.toHaveBeenCalled();
  });

  it('loads the assistants again on demand', async () => {
    renderConnections();
    await screen.findByText('Claude (3f2a91c4)');

    vi.mocked(fetchAssistantConnections).mockResolvedValue([
      connection,
      { ...connection, id: 'another-id', shortId: 'a0b1c2d3' },
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Aktualisieren' }));

    expect(await screen.findByText('Claude (a0b1c2d3)')).toBeVisible();
  });

  it('disconnects an assistant after a confirmation', async () => {
    renderConnections();
    fireEvent.click(await screen.findByRole('button', { name: 'Trennen' }));
    expect(
      await screen.findByText(/„Claude“ \(3f2a91c4\) von workshop kann danach/),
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
    renderConnections();
    fireEvent.click(await screen.findByRole('button', { name: 'Trennen' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Abbrechen' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(disconnectAssistant).not.toHaveBeenCalled();
  });
});

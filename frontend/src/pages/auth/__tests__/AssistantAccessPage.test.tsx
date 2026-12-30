import { fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  allowAssistantAccess,
  fetchAssistantAccessRequest,
} from '@/src/services/backend-service';
import renderWithQueryClient from '@/src/test-helpers/renderWithQueryClient';
import { RequestError } from '@/src/types/errors';

import AssistantAccessPage from '../AssistantAccessPage';

vi.mock('@/src/services/backend-service');

const SEARCH = '?client_id=abc&state=xyz';
const CANCEL_URL = 'https://claude.ai/callback?error=access_denied';

const renderPage = () =>
  renderWithQueryClient(
    <MemoryRouter initialEntries={[`/oauth/authorize${SEARCH}`]}>
      <AssistantAccessPage />
    </MemoryRouter>,
  );

describe('AssistantAccessPage', () => {
  beforeEach(() => {
    vi.mocked(fetchAssistantAccessRequest).mockResolvedValue({
      clientName: 'Claude',
      redirectHost: 'claude.ai',
      userName: 'workshop',
      cancelUrl: CANCEL_URL,
      canAllowWrite: true,
    });
  });

  it('shows who asks for access and where the data goes', async () => {
    renderPage();

    expect(await screen.findByText(/„Claude“/)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('gehen an claude.ai');
    expect(
      screen.getByText('Verwendet Ihre Anmeldung: workshop'),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'Abbrechen' })).toHaveAttribute(
      'href',
      CANCEL_URL,
    );
    expect(fetchAssistantAccessRequest).toHaveBeenCalledWith(SEARCH);
    expect(allowAssistantAccess).not.toHaveBeenCalled();
  });

  it('names a program on the same device instead of its address', async () => {
    vi.mocked(fetchAssistantAccessRequest).mockResolvedValue({
      clientName: 'Claude Code',
      redirectHost: 'localhost',
      userName: 'workshop',
      cancelUrl: 'http://localhost:3118/callback',
      canAllowWrite: true,
    });
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'ein Programm auf diesem Gerät',
    );
  });

  it('returns to the assistant once the user allows the access', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    vi.mocked(allowAssistantAccess).mockResolvedValue({
      redirectTo: 'https://claude.ai/callback?code=1',
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Erlauben' }));

    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith('https://claude.ai/callback?code=1'),
    );
    // only reads unless the user chooses otherwise
    expect(allowAssistantAccess).toHaveBeenCalledWith(SEARCH, false);
    expect(screen.getByRole('button', { name: 'Erlauben' })).toBeDisabled();
  });

  it('allows changes only if the user chooses them', async () => {
    vi.stubGlobal('location', { ...window.location, assign: vi.fn() });
    vi.mocked(allowAssistantAccess).mockResolvedValue({
      redirectTo: 'https://claude.ai/callback?code=1',
    });
    renderPage();

    expect(
      await screen.findByRole('radio', { name: 'Nur lesen' }),
    ).toBeChecked();
    expect(screen.getByText('Darf nichts ändern oder löschen')).toBeVisible();

    fireEvent.click(screen.getByRole('radio', { name: 'Lesen und ändern' }));
    expect(screen.queryByText('Darf nichts ändern oder löschen')).toBeNull();
    expect(screen.getByText(/Rechnungen erstellen$/)).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Erlauben' }));
    await waitFor(() =>
      expect(allowAssistantAccess).toHaveBeenCalledWith(SEARCH, true),
    );
  });

  it('offers no changes to a login that may only read', async () => {
    vi.mocked(fetchAssistantAccessRequest).mockResolvedValue({
      clientName: 'Claude',
      redirectHost: 'claude.ai',
      userName: 'workshop',
      cancelUrl: CANCEL_URL,
      canAllowWrite: false,
    });
    renderPage();

    expect(
      await screen.findByText('Darf nichts ändern oder löschen'),
    ).toBeVisible();
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('explains that the access for assistants is turned off', async () => {
    vi.mocked(fetchAssistantAccessRequest).mockRejectedValue(
      new RequestError('Error! Unknown error', 404),
    );
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Der Zugriff für KI-Assistenten ist ausgeschaltet.',
    );
  });

  it('offers nothing to allow for an invalid request', async () => {
    vi.mocked(fetchAssistantAccessRequest).mockRejectedValue(
      new RequestError('Error! Unknown error', 400),
    );
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Diese Anfrage ist ungültig',
    );
    expect(screen.queryByRole('button', { name: 'Erlauben' })).toBeNull();
  });
});

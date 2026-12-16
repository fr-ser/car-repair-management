import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CurrentUser,
  fetchCurrentUser,
  fetchDatabaseOverview,
  fetchLogs,
} from '@/src/services/backend-service';
import { RequestError } from '@/src/types/errors';

import DebugPage from '../DebugPage';

vi.mock('@/src/services/backend-service', async () => {
  const actual = await vi.importActual('@/src/services/backend-service');
  return {
    ...actual,
    fetchCurrentUser: vi.fn(),
    fetchDatabaseOverview: vi.fn(),
    fetchLogs: vi.fn(),
  };
});

const administration: CurrentUser = {
  userName: 'admin',
  role: 'administration',
};

/** Renders the page and waits until the role of the user is known */
async function renderAs(user: CurrentUser) {
  vi.mocked(fetchCurrentUser).mockResolvedValue(user);
  render(<DebugPage />);
  await screen.findByText(/Debug/);
  await vi.waitFor(() => expect(screen.queryByRole('progressbar')).toBeNull());
}

beforeEach(() => {
  // the database tab loads when the page opens
  vi.mocked(fetchDatabaseOverview).mockResolvedValue([]);
});

function fillForm() {
  fireEvent.change(screen.getByLabelText('Filter (Regex)'), {
    target: { value: 'error|warn' },
  });
  fireEvent.change(screen.getByLabelText('Ausschließen (Regex)'), {
    target: { value: 'scanner' },
  });
  fireEvent.change(screen.getByLabelText('Kontextzeilen'), {
    target: { value: '5' },
  });
}

describe('DebugPage', () => {
  beforeEach(async () => {
    await renderAs(administration);
  });

  it('links to the filtered logs for downloading', () => {
    fillForm();

    expect(screen.getByRole('link', { name: 'Herunterladen' })).toHaveAttribute(
      'href',
      '/api/logs?grep=error%7Cwarn&exclude=scanner&ignoreCase=true&context=5&tail=30&download=true',
    );
  });

  it('links the download to the last searched filter', async () => {
    vi.mocked(fetchLogs).mockResolvedValue('ERROR one\n');
    fillForm();
    fireEvent.click(screen.getByRole('button', { name: 'Suchen' }));
    await screen.findByText('1 Zeile');

    fireEvent.change(screen.getByLabelText('Filter (Regex)'), {
      target: { value: 'typed but not searched' },
    });
    expect(screen.getByRole('link', { name: 'Herunterladen' })).toHaveAttribute(
      'href',
      '/api/logs?grep=error%7Cwarn&exclude=scanner&ignoreCase=true&context=5&tail=30&download=true',
    );
  });

  it('shows the filtered logs on the page after searching', async () => {
    vi.mocked(fetchLogs).mockResolvedValue('ERROR one\nWARN two\n');
    fillForm();

    expect(fetchLogs).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Suchen' }));

    expect(await screen.findByTestId('log-output')).toHaveTextContent(
      'ERROR one WARN two',
    );
    expect(screen.getByText('2 Zeilen')).toBeInTheDocument();
    expect(fetchLogs).toHaveBeenCalledWith({
      level: '',
      grep: 'error|warn',
      exclude: 'scanner',
      ignoreCase: true,
      context: '5',
      tail: '30',
    });
  });

  it('searches right away when choosing a level', async () => {
    vi.mocked(fetchLogs).mockResolvedValue('ERROR one\n');
    fillForm();

    fireEvent.click(screen.getByRole('button', { name: 'Nur Fehler' }));

    expect(await screen.findByText('1 Zeile')).toBeInTheDocument();
    expect(fetchLogs).toHaveBeenCalledWith(
      expect.objectContaining({ level: 'error', grep: 'error|warn' }),
    );
    expect(screen.getByRole('button', { name: 'Nur Fehler' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('link', { name: 'Herunterladen' })).toHaveAttribute(
      'href',
      '/api/logs?level=error&grep=error%7Cwarn&exclude=scanner&ignoreCase=true&context=5&tail=30&download=true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Alle' }));
    await vi.waitFor(() => expect(fetchLogs).toHaveBeenCalledTimes(2));
    expect(fetchLogs).toHaveBeenLastCalledWith(
      expect.objectContaining({ level: '' }),
    );
  });

  it('reports when nothing matches', async () => {
    vi.mocked(fetchLogs).mockResolvedValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Suchen' }));

    expect(await screen.findByText('Keine Treffer')).toBeInTheDocument();
  });

  it('shows the error of a failed search', async () => {
    vi.mocked(fetchLogs).mockRejectedValue(
      new RequestError("Error! Invalid regular expression in 'grep'"),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Suchen' }));

    expect(
      await screen.findByText("Error! Invalid regular expression in 'grep'"),
    ).toBeInTheDocument();
  });

  it('searches again with the same filter to load new log lines', async () => {
    vi.mocked(fetchLogs).mockResolvedValue('LOG one\n');
    fireEvent.click(screen.getByRole('button', { name: 'Suchen' }));
    await screen.findByText('1 Zeile');

    vi.mocked(fetchLogs).mockResolvedValue('LOG one\nLOG two\n');
    fireEvent.click(screen.getByRole('button', { name: 'Suchen' }));

    expect(await screen.findByText('2 Zeilen')).toBeInTheDocument();
    expect(fetchLogs).toHaveBeenCalledTimes(2);
  });
});

describe('DebugPage tabs', () => {
  it('shows the logs first and keeps the inputs of a tab when switching', async () => {
    await renderAs(administration);
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Logs',
      'Datenbank',
      'SQL',
    ]);
    fireEvent.change(screen.getByLabelText('Filter (Regex)'), {
      target: { value: 'Dropbox' },
    });

    fireEvent.click(screen.getByRole('tab', { name: 'SQL' }));
    expect(screen.getByLabelText('SQL (nur lesend)')).toBeVisible();
    expect(screen.getByLabelText('Filter (Regex)')).not.toBeVisible();

    fireEvent.click(screen.getByRole('tab', { name: 'Logs' }));
    expect(screen.getByLabelText('Filter (Regex)')).toBeVisible();
    expect(screen.getByLabelText('Filter (Regex)')).toHaveValue('Dropbox');
  });
});

describe('DebugPage database overview', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the count and newest creation time of each table', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-02-01T11:30:00Z'));
    vi.mocked(fetchDatabaseOverview).mockResolvedValue([
      { table: 'Client', count: 1234, lastCreatedAt: '2026-02-01T08:30:00Z' },
      { table: 'Article', count: 0, lastCreatedAt: null },
      { table: 'Order', count: 3, lastCreatedAt: '2026-02-01T11:00:00Z' },
    ]);
    await renderAs(administration);
    fireEvent.click(screen.getByRole('tab', { name: 'Datenbank' }));

    const table = await screen.findByTestId('database-overview');
    const rows = within(table).getAllByRole('row');
    expect(rows[0]).toHaveTextContent('DatenTabelleAnzahlZuletzt erstellt');
    // in German local time, and how long before loading it was
    // the most recently created first, empty tables last
    expect(rows[1]).toHaveTextContent(
      'AufträgeOrder3Zuletzt erstellt: 01.02.2026, 12:00 (vor 30 Minuten)',
    );
    expect(rows[2]).toHaveTextContent(
      'KundenClient1.234Zuletzt erstellt: 01.02.2026, 09:30 (vor 3 Stunden)',
    );
    expect(rows[3]).toHaveTextContent('ArtikelArticle0Zuletzt erstellt: –');
  });
});

describe('DebugPage access', () => {
  it.each(['user', 'readonly'] as const)(
    'shows nothing of the debug tools to the role %s',
    async (role) => {
      await renderAs({ userName: 'someone', role });

      expect(
        screen.getByText(
          'Diese Seite ist nur für die Administration verfügbar.',
        ),
      ).toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: 'Logs' })).toBeNull();
    },
  );
});

import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CurrentUser,
  fetchCurrentUser,
  fetchDatabaseOverview,
  fetchFail2banStatus,
  fetchLastPageLoads,
  fetchLogs,
} from '@/src/services/backend-service';
import renderWithQueryClient from '@/src/test-helpers/renderWithQueryClient';
import { RequestError } from '@/src/types/errors';

import DebugPage from '../DebugPage';

vi.mock('@/src/services/backend-service', async () => {
  const actual = await vi.importActual('@/src/services/backend-service');
  return {
    ...actual,
    fetchCurrentUser: vi.fn(),
    fetchDatabaseOverview: vi.fn(),
    fetchFail2banStatus: vi.fn(),
    fetchLastPageLoads: vi.fn(),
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
  renderWithQueryClient(<DebugPage />);
  await screen.findByText(/Debug/);
  await vi.waitFor(() => expect(screen.queryByRole('progressbar')).toBeNull());
}

beforeEach(() => {
  // the activity tab loads when the page opens
  vi.mocked(fetchDatabaseOverview).mockResolvedValue([]);
  vi.mocked(fetchLastPageLoads).mockResolvedValue([]);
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
    fireEvent.click(screen.getByRole('tab', { name: 'Logs' }));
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
      new RequestError("Error! Invalid regular expression in 'grep'", 400),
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
  it('shows the activity first and keeps the inputs of a tab when switching', async () => {
    await renderAs(administration);
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Aktivität',
      'Logs',
      'fail2ban',
      'SQL',
    ]);
    expect(await screen.findByTestId('user-activity-empty')).toBeVisible();
    expect(screen.getByLabelText('Filter (Regex)')).not.toBeVisible();

    fireEvent.click(screen.getByRole('tab', { name: 'Logs' }));
    expect(screen.getByTestId('user-activity-empty')).not.toBeVisible();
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

describe('DebugPage activity', () => {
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

  it('shows the latest page load of each user', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-02-01T11:30:00Z'));
    const iPhone = {
      userName: 'workshop',
      deviceType: 'mobile',
      os: 'iOS 26.0',
      browser: 'Safari 26.0',
      screenWidth: 375,
      screenHeight: 667,
      windowWidth: 375,
      windowHeight: 548,
      pixelRatio: 2,
      touchPoints: 5,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X)',
      createdAt: '2026-01-01T08:00:00Z',
      updatedAt: '2026-02-01T11:20:00Z',
    };
    vi.mocked(fetchLastPageLoads).mockResolvedValue([
      iPhone,
      {
        ...iPhone,
        userName: 'admin',
        deviceType: null,
        os: null,
        browser: null,
        screenWidth: 1920,
        screenHeight: 1080,
        windowWidth: 1903,
        windowHeight: 959,
        pixelRatio: 1.100000023841858,
        touchPoints: 0,
        userAgent: null,
        updatedAt: '2026-01-29T11:30:00Z',
      },
    ]);
    await renderAs(administration);

    const table = await screen.findByTestId('user-activity');
    const rows = within(table).getAllByRole('row');
    expect(rows[0]).toHaveTextContent(
      'BenutzerLetzter SeitenaufrufGerätFensterBildschirm',
    );
    // in German local time, and how long before loading it was
    expect(rows[1]).toHaveTextContent(
      'workshop01.02.2026, 12:20 (vor 10 Minuten)Handy, iOS 26.0, Safari 26.0Fenster: 375×548Bildschirm: 375×667, 2x',
    );
    // what the user agent did not tell is left out
    expect(rows[2]).toHaveTextContent(
      'admin29.01.2026, 12:30 (vor 3 Tagen)UnbekanntFenster: 1903×959Bildschirm: 1920×1080, 1,1x',
    );
    // the full user agent is in the tooltip of the device
    expect(within(rows[1]).getByTitle(iPhone.userAgent)).toHaveTextContent(
      'Handy, iOS 26.0, Safari 26.0',
    );
  });

  it('reloads both tables', async () => {
    await renderAs(administration);
    await screen.findByTestId('user-activity-empty');

    fireEvent.click(screen.getByRole('button', { name: 'Aktualisieren' }));

    await vi.waitFor(() => expect(fetchLastPageLoads).toHaveBeenCalledTimes(2));
    expect(fetchDatabaseOverview).toHaveBeenCalledTimes(2);
  });
});

describe('DebugPage fail2ban', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  async function openFail2banTab() {
    await renderAs(administration);
    fireEvent.click(screen.getByRole('tab', { name: 'fail2ban' }));
  }

  it('loads the status only when its tab is opened', async () => {
    vi.mocked(fetchFail2banStatus).mockResolvedValue({
      state: 'not_installed',
    });
    await renderAs(administration);
    expect(fetchFail2banStatus).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('tab', { name: 'fail2ban' }));

    expect(
      await screen.findByText(
        'fail2ban ist auf diesem Rechner nicht installiert.',
      ),
    ).toBeVisible();
    expect(fetchFail2banStatus).toHaveBeenCalledTimes(1);

    // switching back and forth keeps the loaded status
    fireEvent.click(screen.getByRole('tab', { name: 'Logs' }));
    fireEvent.click(screen.getByRole('tab', { name: 'fail2ban' }));
    expect(fetchFail2banStatus).toHaveBeenCalledTimes(1);
  });

  it('shows the counters, configuration and bans of each jail', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-17T10:30:00Z'));
    const scannerIps = [1, 2, 3, 4, 5, 6].map((host) => `198.51.100.${host}`);
    vi.mocked(fetchFail2banStatus).mockResolvedValue({
      state: 'running',
      jails: [
        {
          name: 'car-repair',
          currentlyFailed: 3,
          totalFailed: 1234,
          totalBanned: 0,
          bannedIps: [],
          bans: [],
          config: {
            maxRetry: 10,
            findTime: 3600,
            banTime: 3600,
            banTimeIncrement: true,
            maxBanTime: 7 * 24 * 3600,
            ignoredIps: ['127.0.0.1/8', '192.168.0.0/16'],
          },
        },
        {
          name: 'car-repair-scanner',
          currentlyFailed: 0,
          totalFailed: 55,
          totalBanned: 18,
          bannedIps: scannerIps,
          bans: null,
          config: {
            maxRetry: 3,
            findTime: 3600,
            banTime: 5400,
            banTimeIncrement: false,
            maxBanTime: null,
            ignoredIps: [],
          },
        },
        {
          name: 'sshd',
          currentlyFailed: 0,
          totalFailed: 7,
          totalBanned: 2,
          bannedIps: ['203.0.113.5', '2001:db8::9'],
          bans: [
            {
              ip: '203.0.113.5',
              bannedSince: '2026-12-17T10:00:00Z',
              bannedUntil: '2026-12-17T12:00:00Z',
            },
            {
              ip: '2001:db8::9',
              bannedSince: '2026-12-17T10:29:00Z',
              bannedUntil: null,
            },
          ],
          config: null,
        },
      ],
    });
    await openFail2banTab();

    const app = await screen.findByTestId('fail2ban-jail-car-repair');
    expect(within(app).getByRole('heading', { level: 2 })).toHaveTextContent(
      'Anmeldungen in der App car-repair',
    );
    expect(app).toHaveTextContent(
      'Fehlversuche, die für eine Sperre zählen3Fehlversuche seit dem Start von fail2ban1.234Sperren seit dem Start von fail2ban0',
    );
    expect(app).toHaveTextContent(
      'KonfigurationFehlversuche bis zur Sperre10Zeitraum, in dem sie zählen1 StundeDauer der Sperre1 Stunde' +
        'Weitere Sperren derselben Adressejedes Mal länger, höchstens 1 Woche' +
        'Nie gesperrte Adressen127.0.0.1/8, 192.168.0.0/16',
    );
    expect(app).toHaveTextContent('Keine gesperrten Adressen.');

    // a jail with many bans lists only the addresses
    const scanner = screen.getByTestId('fail2ban-jail-car-repair-scanner');
    expect(
      within(scanner).getByRole('heading', { level: 2 }),
    ).toHaveTextContent('Angriffsversuche auf die App car-repair-scanner');
    expect(scanner).toHaveTextContent(
      'Dauer der Sperre90 MinutenWeitere Sperren derselben Adressegleich langNie gesperrte Adressenkeine',
    );
    expect(scanner).toHaveTextContent('6 gesperrte Adressen:');
    expect(
      within(scanner)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(scannerIps);
    expect(within(scanner).queryByRole('table')).toBeNull();

    const ssh = screen.getByTestId('fail2ban-jail-sshd');
    expect(within(ssh).getByRole('heading', { level: 2 })).toHaveTextContent(
      'SSH-Anmeldungen sshd',
    );
    expect(ssh).toHaveTextContent(
      'Die Konfiguration konnte nicht gelesen werden.',
    );
    const rows = within(ssh).getAllByRole('row');
    expect(rows[0]).toHaveTextContent('IP-AdresseGesperrt seitGesperrt bis');
    // in German local time, and how long before or after loading it is
    expect(rows[1]).toHaveTextContent(
      '203.0.113.5Gesperrt seit: 17.12.2026, 11:00 (vor 30 Minuten)Gesperrt bis: 17.12.2026, 13:00 (in 2 Stunden)',
    );
    expect(rows[2]).toHaveTextContent(
      '2001:db8::9Gesperrt seit: 17.12.2026, 11:29 (vor 1 Minute)Gesperrt bis: dauerhaft',
    );
  });

  it.each([
    [
      'permanent bans, which are not followed by others',
      { banTime: null },
      'Dauer der SperredauerhaftNie gesperrte Adressen',
    ],
    [
      'longer bans without a limit',
      { maxBanTime: null },
      'Weitere Sperren derselben Adressejedes Mal längerNie gesperrte Adressen',
    ],
  ])('shows a configuration with %s', async (_name, config, expected) => {
    vi.mocked(fetchFail2banStatus).mockResolvedValue({
      state: 'running',
      jails: [
        {
          name: 'sshd',
          currentlyFailed: 0,
          totalFailed: 0,
          totalBanned: 0,
          bannedIps: [],
          bans: [],
          config: {
            maxRetry: 5,
            findTime: 3600,
            banTime: 3600,
            banTimeIncrement: true,
            maxBanTime: 604800,
            ignoredIps: ['::1'],
            ...config,
          },
        },
      ],
    });
    await openFail2banTab();
    expect(await screen.findByTestId('fail2ban-jail-sshd')).toHaveTextContent(
      expected,
    );
  });

  it('reports why fail2ban does not answer', async () => {
    vi.mocked(fetchFail2banStatus).mockResolvedValue({
      state: 'not_running',
      detail: 'sudo: a password is required',
    });
    await openFail2banTab();

    expect(
      await screen.findByText(
        'fail2ban läuft nicht oder ist für die App nicht erreichbar: sudo: a password is required',
      ),
    ).toBeVisible();
  });

  it('reports when fail2ban watches no logins', async () => {
    vi.mocked(fetchFail2banStatus).mockResolvedValue({
      state: 'running',
      jails: [],
    });
    await openFail2banTab();

    expect(
      await screen.findByText(
        'fail2ban läuft, überwacht aber keine Anmeldungen.',
      ),
    ).toBeVisible();
  });

  it('shows the error of a failed request and loads again on demand', async () => {
    vi.mocked(fetchFail2banStatus).mockRejectedValue(
      new RequestError('Error! Internal server error', 500),
    );
    await openFail2banTab();
    expect(
      await screen.findByText('Error! Internal server error'),
    ).toBeVisible();

    vi.mocked(fetchFail2banStatus).mockResolvedValue({
      state: 'not_installed',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Aktualisieren' }));

    expect(
      await screen.findByText(
        'fail2ban ist auf diesem Rechner nicht installiert.',
      ),
    ).toBeVisible();
    expect(screen.queryByText('Error! Internal server error')).toBeNull();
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

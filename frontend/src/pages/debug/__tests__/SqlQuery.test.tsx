import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { runSqlQuery } from '@/src/services/backend-service';
import { RequestError } from '@/src/types/errors';

import SqlQuery from '../SqlQuery';

vi.mock('@/src/services/backend-service', async () => {
  const actual = await vi.importActual('@/src/services/backend-service');
  return { ...actual, runSqlQuery: vi.fn() };
});

function setSql(sql: string) {
  fireEvent.change(screen.getByLabelText('SQL (nur lesend)'), {
    target: { value: sql },
  });
}

describe('SqlQuery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SqlQuery />
      </QueryClientProvider>,
    );
  });

  it('shows the result of a query as a table', async () => {
    vi.mocked(runSqlQuery).mockResolvedValue({
      columns: ['id', 'lastName'],
      rows: [
        [1, 'Lovelace'],
        [2, null],
      ],
      truncated: false,
    });
    setSql('SELECT id, lastName FROM Client');

    expect(runSqlQuery).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Ausführen' }));

    const table = await screen.findByTestId('sql-result');
    expect(runSqlQuery).toHaveBeenCalledWith(
      'SELECT id, lastName FROM Client',
      expect.anything(),
    );
    expect(screen.getByText('2 Zeilen')).toBeInTheDocument();
    const rows = within(table).getAllByRole('row');
    expect(rows.map((row) => row.textContent)).toEqual([
      'idlastName',
      '1Lovelace',
      '2NULL',
    ]);
  });

  it('runs the query with Ctrl+Enter', async () => {
    vi.mocked(runSqlQuery).mockResolvedValue({
      columns: ['one'],
      rows: [[1]],
      truncated: false,
    });
    setSql('SELECT 1 AS one');

    fireEvent.keyDown(screen.getByLabelText('SQL (nur lesend)'), {
      key: 'Enter',
      ctrlKey: true,
    });

    expect(await screen.findByText('1 Zeile')).toBeInTheDocument();
  });

  it('says when the result was truncated', async () => {
    vi.mocked(runSqlQuery).mockResolvedValue({
      columns: ['i'],
      rows: [[1]],
      truncated: true,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ausführen' }));

    expect(await screen.findByText(/gekürzt/)).toBeInTheDocument();
  });

  it('shows the error of a failed query', async () => {
    vi.mocked(runSqlQuery).mockRejectedValue(
      new RequestError('Error! near "SELEKT": syntax error'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ausführen' }));

    expect(
      await screen.findByText('Error! near "SELEKT": syntax error'),
    ).toBeInTheDocument();
  });

  it('cannot run an empty query', () => {
    setSql('  ');
    expect(screen.getByRole('button', { name: 'Ausführen' })).toBeDisabled();
  });
});

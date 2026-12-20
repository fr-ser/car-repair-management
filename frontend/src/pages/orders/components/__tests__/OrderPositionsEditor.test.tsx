import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { PositionFormRow } from '@/src/types/orders';

import OrderPositionsEditor from '../OrderPositionsEditor';

vi.mock('@/src/services/backend-service', () => ({
  fetchArticles: vi.fn().mockResolvedValue({ data: [] }),
}));

function item(
  fields: Partial<Record<'articleId' | 'description' | 'amount', string>>,
  netSum: number,
): PositionFormRow {
  return {
    id: `item-${Math.random()}`,
    type: 'item',
    text: { value: '' },
    articleId: { value: fields.articleId ?? '' },
    description: { value: fields.description ?? '' },
    pricePerUnit: { value: '26,10' },
    amount: { value: fields.amount ?? '1' },
    discount: { value: '5' },
    netSum,
  };
}

function renderPositions(positions: PositionFormRow[]) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <OrderPositionsEditor
        positions={positions}
        onAddHeading={vi.fn()}
        onAddItem={vi.fn()}
        onUpdate={vi.fn()}
        onMove={vi.fn()}
        onRemove={vi.fn()}
      />
    </QueryClientProvider>,
  );
}

describe('OrderPositionsEditor', () => {
  it('highlights an item that adds nothing to the total', () => {
    renderPositions([
      item({ articleId: '716403', description: 'Mounting kit' }, 24.8),
      item(
        { articleId: '716403', description: 'Mounting kit', amount: '0' },
        0,
      ),
    ]);

    expect(screen.getByTestId('position-item-0')).not.toHaveAttribute(
      'data-without-value',
    );
    expect(screen.getByTestId('position-item-1')).toHaveAttribute(
      'data-without-value',
    );
    expect(screen.getAllByText('Position ohne Wert')).toHaveLength(1);
  });

  it('does not highlight a new item that is still empty', () => {
    renderPositions([item({ amount: '' }, 0)]);

    expect(screen.getByTestId('position-item-0')).not.toHaveAttribute(
      'data-without-value',
    );
    expect(screen.queryByText('Position ohne Wert')).toBeNull();
  });
});

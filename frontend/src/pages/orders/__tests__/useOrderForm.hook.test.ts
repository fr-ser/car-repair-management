import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { BackendOrderWithPositions } from '@/src/types/backend-contracts';

import { useOrderForm } from '../useOrderForm.hook';

const order = {
  id: 1,
  title: 'Service',
  description: 'Oil change',
  orderDate: '2026-03-01',
  kmStand: '12000',
  status: 'in_progress',
  paymentMethod: 'cash',
  paymentDueDate: '2026-03-15',
  carId: 2,
  clientId: 3,
  positions: [],
} as unknown as BackendOrderWithPositions;

describe('useOrderForm', () => {
  it('sends cleared optional fields as null so an update clears them', () => {
    const { result } = renderHook(() => useOrderForm(order));

    act(() => {
      result.current.onFormInputChange('description', '');
      result.current.onFormInputChange('kmStand', '');
      result.current.onFormInputChange('paymentMethod', '');
      result.current.onFormInputChange('paymentDueDate', null);
    });

    let payload;
    act(() => {
      payload = result.current.getPayload();
    });
    expect(payload).toMatchObject({
      description: null,
      kmStand: null,
      paymentMethod: null,
      paymentDueDate: null,
    });
  });

  it('rounds each line like the invoice does', () => {
    const { result } = renderHook(() => useOrderForm(order));

    act(() => result.current.addItem());
    act(() => {
      result.current.updatePosition(0, 'pricePerUnit', '0,333');
      result.current.updatePosition(0, 'amount', '1');
    });

    expect(result.current.formData.positions[0].netSum).toBe(0.33);
  });
});

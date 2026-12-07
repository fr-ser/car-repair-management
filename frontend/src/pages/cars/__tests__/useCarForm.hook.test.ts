import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { BackendCar } from '@/src/types/backend-contracts';

import { useCarForm } from '../useCarForm.hook';

describe('useCarForm', () => {
  it('sends cleared fields as null so an update clears them', () => {
    const car = {
      id: 1,
      licensePlate: 'B-AB 123',
      manufacturer: 'VW',
      model: 'Golf',
      comment: 'old comment',
      oilChangeKm: 1000,
      inspectionDate: '2026-05-01',
      clientId: 4,
    } as unknown as BackendCar;
    const { result } = renderHook(() => useCarForm(car));

    act(() => {
      result.current.onFormInputChange('comment', '');
      result.current.onFormInputChange('oilChangeKm', '');
      result.current.onFormInputChange('inspectionDate', null);
    });

    expect(result.current.getPayload()).toMatchObject({
      licensePlate: 'B-AB 123',
      comment: null,
      oilChangeKm: null,
      inspectionDate: null,
      clientId: 4,
    });
  });
});

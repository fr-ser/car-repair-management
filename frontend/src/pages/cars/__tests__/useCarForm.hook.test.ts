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

    let payload;
    // it also updates the errors of the fields
    act(() => {
      payload = result.current.getPayload();
    });
    expect(payload).toMatchObject({
      licensePlate: 'B-AB 123',
      comment: null,
      oilChangeKm: null,
      inspectionDate: null,
      clientId: 4,
    });
  });

  it('shows missing and invalid fields until they are changed', () => {
    const { result } = renderHook(() => useCarForm());
    act(() => {
      result.current.onFormInputChange('model', 'Golf');
      result.current.onFormInputChange('tires', '195');
    });

    act(() => expect(() => result.current.getPayload()).toThrow());
    const { licensePlate, model, tires } = result.current.formData;
    expect(licensePlate.errorMessage).toBeDefined();
    expect(model.errorMessage).toBeUndefined();
    expect(tires.errorMessage).toContain('195/60 R16 93H');

    act(() => result.current.onFormInputChange('tires', '195/60 R16 93H'));
    expect(result.current.formData.tires.errorMessage).toBeUndefined();
  });
});

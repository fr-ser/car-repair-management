import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { BackendClient } from '@/src/types/backend-contracts';

import { useClientForm } from '../useClientForm.hook';

describe('useClientForm', () => {
  it('sends cleared fields as null so an update clears them', () => {
    const client = {
      id: 1,
      lastName: 'Doe',
      email: 'doe@example.com',
      phoneNumber: '0123',
    } as unknown as BackendClient;
    const { result } = renderHook(() => useClientForm(client));

    act(() => {
      result.current.onFormInputChange('email', '');
    });

    let payload;
    // it also updates the errors of the fields
    act(() => {
      payload = result.current.getPayload();
    });
    expect(payload).toMatchObject({
      lastName: 'Doe',
      phoneNumber: '0123',
      email: null,
      comment: null,
    });
  });
});

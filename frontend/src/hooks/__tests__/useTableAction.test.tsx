import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { RequestError } from '@/src/types/errors';

import useTableAction from '../useTableAction';

const showNotification = vi.fn();
vi.mock('@/src/hooks/notification/useNotification', () => ({
  default: () => ({ showNotification }),
}));

const texts = { done: 'Deleted', conflict: 'Still has orders' };

function setup() {
  const refetch = vi.fn(() => Promise.resolve());
  const { result } = renderHook(() => useTableAction(refetch));
  return { runTableAction: result.current, refetch };
}

describe('useTableAction', () => {
  it('shows the result and reloads the table', async () => {
    const { runTableAction, refetch } = setup();

    await runTableAction(() => Promise.resolve(), texts);

    expect(showNotification).toHaveBeenCalledExactlyOnceWith({
      message: 'Deleted',
    });
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('explains a conflict', async () => {
    const { runTableAction, refetch } = setup();

    await runTableAction(
      () => Promise.reject(new RequestError('Error! Conflict', 409)),
      texts,
    );

    expect(showNotification).toHaveBeenCalledExactlyOnceWith({
      level: 'error',
      message: 'Still has orders',
    });
    expect(refetch).not.toHaveBeenCalled();
  });

  it('reloads the table if the record no longer exists', async () => {
    const { runTableAction, refetch } = setup();

    await runTableAction(
      () => Promise.reject(new RequestError('Error! Record not found', 404)),
      texts,
    );

    expect(showNotification).toHaveBeenCalledExactlyOnceWith({
      level: 'error',
      message: 'Der Eintrag existiert nicht mehr.',
    });
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('shows the message of any other error', async () => {
    const { runTableAction, refetch } = setup();

    await runTableAction(
      () => Promise.reject(new TypeError('Failed to fetch')),
      texts,
    );

    expect(showNotification).toHaveBeenCalledExactlyOnceWith({
      level: 'error',
      message: 'Failed to fetch',
    });
    expect(refetch).not.toHaveBeenCalled();
  });
});

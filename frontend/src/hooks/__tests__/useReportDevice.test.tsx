import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CurrentUser, reportDevice } from '@/src/services/backend-service';

import useReportDevice from '../useReportDevice';

vi.mock('@/src/services/backend-service', () => ({
  reportDevice: vi.fn(),
}));

const user: CurrentUser = { userName: 'someone', role: 'user' };

beforeEach(() => {
  vi.mocked(reportDevice).mockResolvedValue();
});

describe('useReportDevice', () => {
  it('waits for the signed-in user', () => {
    const hook = renderHook(({ currentUser }) => useReportDevice(currentUser), {
      initialProps: { currentUser: undefined as CurrentUser | undefined },
    });
    expect(reportDevice).not.toHaveBeenCalled();

    hook.rerender({ currentUser: user });
    expect(reportDevice).toHaveBeenCalledOnce();
  });

  it('reports the device only once, even when the user is loaded again', () => {
    const hook = renderHook(({ currentUser }) => useReportDevice(currentUser), {
      initialProps: { currentUser: user },
    });
    hook.rerender({ currentUser: { ...user } });
    hook.rerender({ currentUser: { ...user, userName: 'other' } });

    expect(reportDevice).toHaveBeenCalledOnce();
  });

  it('ignores a failed report', async () => {
    vi.mocked(reportDevice).mockRejectedValue(new Error('offline'));

    renderHook(() => useReportDevice(user));
    // Vitest fails the run on an unhandled rejection
    await vi.waitFor(() => expect(reportDevice).toHaveBeenCalledOnce());
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});

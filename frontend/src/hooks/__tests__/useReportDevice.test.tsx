import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import * as React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import useCurrentUser from '@/src/hooks/useCurrentUser';
import { fetchCurrentUser, reportDevice } from '@/src/services/backend-service';

import useReportDevice from '../useReportDevice';

vi.mock('@/src/services/backend-service', () => ({
  fetchCurrentUser: vi.fn(),
  reportDevice: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(fetchCurrentUser).mockResolvedValue({
    userName: 'someone',
    role: 'user',
  });
  vi.mocked(reportDevice).mockResolvedValue();
});

function setup(path: string) {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>
    </QueryClientProvider>
  );
  return { queryClient, ...renderHook(() => useReportDevice(), { wrapper }) };
}

describe('useReportDevice', () => {
  it('reports the device once the user is known', async () => {
    setup('/documents');

    await waitFor(() => expect(reportDevice).toHaveBeenCalledOnce());
  });

  it('does not report the device of the diagnostics user, which may not store it', async () => {
    vi.mocked(fetchCurrentUser).mockResolvedValue({
      userName: 'diagnostics',
      role: 'diagnostics',
    });
    setup('/documents');
    await waitFor(() => expect(fetchCurrentUser).toHaveBeenCalledOnce());
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

    expect(reportDevice).not.toHaveBeenCalled();
  });

  it('does not report the device on the login page', async () => {
    setup('/login');
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

    expect(fetchCurrentUser).not.toHaveBeenCalled();
    expect(reportDevice).not.toHaveBeenCalled();
  });

  it('reports the device only once, even when the user is loaded again', async () => {
    const { queryClient } = setup('/documents');
    await waitFor(() => expect(reportDevice).toHaveBeenCalledOnce());

    await queryClient.refetchQueries({ queryKey: ['current-user'] });

    expect(fetchCurrentUser).toHaveBeenCalledTimes(2);
    expect(reportDevice).toHaveBeenCalledOnce();
  });

  it('shares the request for the user with the rest of the app', async () => {
    const queryClient = new QueryClient();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>{children}</MemoryRouter>
      </QueryClientProvider>
    );
    renderHook(
      () => {
        useReportDevice();
        return useCurrentUser();
      },
      { wrapper },
    );

    await waitFor(() => expect(reportDevice).toHaveBeenCalledOnce());
    expect(fetchCurrentUser).toHaveBeenCalledOnce();
  });

  it('ignores a failed report', async () => {
    vi.mocked(reportDevice).mockRejectedValue(new Error('offline'));

    setup('/documents');
    // Vitest fails the run on an unhandled rejection
    await waitFor(() => expect(reportDevice).toHaveBeenCalledOnce());
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  });
});

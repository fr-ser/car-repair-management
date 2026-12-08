/**
 * @vitest-environment-options {"url": "http://192.168.178.20:8080/orders?search=a"}
 */
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchAppInfo } from '@/src/services/backend-service';
import { isIpAddress } from '@/src/utils/hosts';

import { PublicUrlHint } from '../PublicUrlHint';

vi.mock('@/src/services/backend-service', () => ({ fetchAppInfo: vi.fn() }));

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <PublicUrlHint />
    </MemoryRouter>,
  );
}

describe('isIpAddress', () => {
  it.each(['192.168.178.20', '127.0.0.1', '[::1]', '[fe80::1]'])(
    'recognizes %s',
    (host) => expect(isIpAddress(host)).toBe(true),
  );

  it.each(['example.com', 'localhost', 'pi', '1.2.3.example.com'])(
    'does not take %s for an IP address',
    (host) => expect(isIpAddress(host)).toBe(false),
  );
});

describe('PublicUrlHint on access by IP address', () => {
  beforeEach(() => {
    vi.mocked(fetchAppInfo).mockReset();
  });

  it('links to the same page on the public URL', async () => {
    vi.mocked(fetchAppInfo).mockResolvedValue({
      publicUrl: 'https://example.com',
    });
    renderAt('/orders?search=a');

    const link = await screen.findByRole('link', { name: 'example.com' });
    expect(link).toHaveAttribute('href', 'https://example.com/orders?search=a');
  });

  it('can be closed', async () => {
    vi.mocked(fetchAppInfo).mockResolvedValue({
      publicUrl: 'https://example.com',
    });
    renderAt('/orders');

    fireEvent.click(await screen.findByRole('button', { name: /close/i }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows nothing without a public URL', async () => {
    vi.mocked(fetchAppInfo).mockResolvedValue({ publicUrl: null });
    renderAt('/orders');

    await vi.waitFor(() => expect(fetchAppInfo).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does not ask the server on the login page', () => {
    renderAt('/login');
    expect(fetchAppInfo).not.toHaveBeenCalled();
  });
});

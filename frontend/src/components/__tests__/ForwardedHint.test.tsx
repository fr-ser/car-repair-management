/**
 * @vitest-environment-options {"url": "https://example.com/orders"}
 */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchCurrentUser } from '@/src/services/backend-service';
import renderWithQueryClient from '@/src/test-helpers/renderWithQueryClient';

import { ForwardedHint } from '../ForwardedHint';

vi.mock('@/src/services/backend-service', () => ({
  fetchCurrentUser: vi.fn(),
}));

function renderAt(path: string, referrer: string) {
  vi.spyOn(document, 'referrer', 'get').mockReturnValue(referrer);
  renderWithQueryClient(
    <MemoryRouter initialEntries={[path]}>
      <ForwardedHint />
      <Link to="/orders">after login</Link>
    </MemoryRouter>,
  );
}

describe('ForwardedHint', () => {
  beforeEach(() => {
    vi.mocked(fetchCurrentUser).mockResolvedValue({
      userName: 'user',
      permissions: [],
    });
  });

  it('asks a signed-in user from the IP address to update the bookmark', async () => {
    renderAt('/orders', 'http://192.0.2.1/');

    const hint = await screen.findByRole('alert');
    expect(hint).toHaveTextContent('example.com');
    expect(hint).toHaveTextContent('Lesezeichen');

    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('waits until after the login', async () => {
    renderAt('/login?from=%2Forders&forwarded=true', 'https://example.com/');
    expect(screen.queryByRole('alert')).toBeNull();

    fireEvent.click(screen.getByRole('link', { name: 'after login' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it.each(['', 'https://example.com/cars'])(
    'shows nothing with the referrer "%s"',
    async (referrer) => {
      renderAt('/orders', referrer);

      await waitFor(() => expect(fetchCurrentUser).toHaveBeenCalled());
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );
});

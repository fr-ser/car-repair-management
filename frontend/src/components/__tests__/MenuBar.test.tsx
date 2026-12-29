import { fireEvent, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  UserRole,
  fetchAppInfo,
  fetchCurrentUser,
  signOut,
} from '@/src/services/backend-service';
import renderWithQueryClient from '@/src/test-helpers/renderWithQueryClient';

import MenuBar from '../MenuBar';

vi.mock('@/src/services/backend-service', () => ({
  fetchAppInfo: vi.fn(),
  fetchCurrentUser: vi.fn(),
  signOut: vi.fn(),
}));

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

function mockRole(role: UserRole) {
  vi.mocked(fetchCurrentUser).mockResolvedValue({ userName: 'someone', role });
}

beforeEach(() => {
  mockRole('user');
  vi.mocked(fetchAppInfo).mockResolvedValue({ publicUrl: null, mcpUrl: null });
});

describe('MenuBar assistants item', () => {
  function renderMenuBar() {
    renderWithQueryClient(
      <MemoryRouter>
        <MenuBar />
      </MemoryRouter>,
    );
  }

  it.each(['user', 'readonly'] as const)(
    'is hidden from the role %s',
    async (role) => {
      mockRole(role);
      vi.mocked(fetchAppInfo).mockResolvedValue({
        publicUrl: null,
        mcpUrl: 'https://example.com/api/mcp',
      });
      renderMenuBar();

      await vi.waitFor(() => expect(fetchAppInfo).toHaveBeenCalled());
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(
        screen.queryByRole('button', { name: 'KI-Assistenten' }),
      ).toBeNull();
    },
  );

  it('leads the administration to the connected assistants', async () => {
    mockRole('administration');
    vi.mocked(fetchAppInfo).mockResolvedValue({
      publicUrl: null,
      mcpUrl: 'https://example.com/api/mcp',
    });
    renderMenuBar();

    fireEvent.click(
      await screen.findByRole('button', { name: 'KI-Assistenten' }),
    );
    expect(mockNavigate).toHaveBeenCalledWith('/assistants');
  });

  it('is hidden when assistants are turned off', async () => {
    mockRole('administration');
    renderMenuBar();

    await screen.findByRole('button', { name: 'Debug' });
    await vi.waitFor(() => expect(fetchAppInfo).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'KI-Assistenten' })).toBeNull();
  });
});

describe('MenuBar debug item', () => {
  function renderMenuBar() {
    renderWithQueryClient(
      <MemoryRouter>
        <MenuBar />
      </MemoryRouter>,
    );
  }

  it('shows the debug navigation item to the administration user', async () => {
    mockRole('administration');
    renderMenuBar();

    fireEvent.click(await screen.findByRole('button', { name: 'Debug' }));
    expect(mockNavigate).toHaveBeenCalledWith('/debug');
  });

  it.each(['user', 'readonly'] as const)(
    'hides the debug navigation item from the role %s',
    async (role) => {
      mockRole(role);
      renderMenuBar();

      await vi.waitFor(() => expect(fetchCurrentUser).toHaveBeenCalled());
      // let the request resolve before checking that nothing appeared
      await screen.findByRole('button', { name: 'Kunden' });
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(screen.queryByRole('button', { name: 'Debug' })).toBeNull();
    },
  );

  it('does not ask for the user on the login page', () => {
    renderWithQueryClient(
      <MemoryRouter initialEntries={['/login']}>
        <MenuBar />
      </MemoryRouter>,
    );

    expect(fetchCurrentUser).not.toHaveBeenCalled();
  });
});

describe('MenuBar active item', () => {
  function renderAt(path: string) {
    renderWithQueryClient(
      <MemoryRouter initialEntries={[path]}>
        <MenuBar />
      </MemoryRouter>,
    );
  }

  it('highlights the item of the current route', () => {
    renderAt('/documents');

    expect(screen.getByRole('button', { name: 'Dokumente' })).toHaveClass(
      'MuiButton-contained',
    );
    expect(screen.getByRole('button', { name: 'Kunden' })).not.toHaveClass(
      'MuiButton-contained',
    );
  });

  it('highlights the list item on its detail routes', () => {
    renderAt('/clients/5');

    expect(screen.getByRole('button', { name: 'Kunden' })).toHaveClass(
      'MuiButton-contained',
    );
  });

  it('highlights nothing on a route without a navigation item', () => {
    renderAt('/login');

    for (const button of screen.getAllByRole('button')) {
      expect(button).not.toHaveClass('MuiButton-contained');
    }
  });

  it('highlights the debug item on /debug', async () => {
    mockRole('administration');
    renderAt('/debug');

    expect(await screen.findByRole('button', { name: 'Debug' })).toHaveClass(
      'MuiButton-contained',
    );
  });
});

describe('MenuBar sign out', () => {
  it('signs out when clicking "Abmelden"', () => {
    renderWithQueryClient(
      <MemoryRouter>
        <MenuBar />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Abmelden' }));
    expect(signOut).toHaveBeenCalledOnce();
  });
});

import { fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { signIn } from '@/src/services/backend-service';

import LoginPage from '../LoginPage';

vi.mock('@/src/services/backend-service');

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('LoginPage Component', () => {
  it('allows user to type in username and password fields', async () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    const usernameInput = screen.getByLabelText('Benutzername');
    const passwordInput = screen.getByLabelText('Passwort');

    await act(async () => {
      fireEvent.change(usernameInput, { target: { value: 'testuser' } });
      fireEvent.change(passwordInput, { target: { value: 'testpassword' } });
      fireEvent.click(screen.getByRole('button', { name: 'Einloggen' }));
    });

    expect(signIn).toHaveBeenCalledWith('testuser', 'testpassword');
  });

  it.each([
    ['/login?from=%2Forders%2F12', '/orders/12'],
    ['/login', '/'],
  ])('leads from %s to %s after the login', async (loginPage, target) => {
    render(
      <MemoryRouter initialEntries={[loginPage]}>
        <LoginPage />
      </MemoryRouter>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Einloggen' }));
    });

    expect(mockNavigate).toHaveBeenCalledWith(target, { replace: true });
  });

  it('stays on the login page when the login fails', async () => {
    vi.mocked(signIn).mockRejectedValueOnce(new Error('login failed'));
    render(
      <MemoryRouter initialEntries={['/login?from=%2Fcars']}>
        <LoginPage />
      </MemoryRouter>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Einloggen' }));
    });

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});

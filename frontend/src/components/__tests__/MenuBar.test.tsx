import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { signOut } from '@/src/services/backend-service';

import MenuBar from '../MenuBar';

vi.mock('@/src/services/backend-service', () => ({ signOut: vi.fn() }));

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

function doubleClick(element: HTMLElement) {
  fireEvent.click(element);
  vi.advanceTimersByTime(200);
  fireEvent.click(element);
}

describe('MenuBar debug trigger', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    render(
      <MemoryRouter>
        <MenuBar />
      </MemoryRouter>,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('hides the debug navigation item by default', () => {
    expect(screen.queryByRole('button', { name: 'Debug' })).toBeNull();
  });

  it('shows the debug navigation item on a double click on the title without navigating', () => {
    doubleClick(screen.getByText('Web-Verwaltung v2'));

    expect(mockNavigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Debug' }));
    expect(mockNavigate).toHaveBeenCalledWith('/debug');
  });

  it('hides the debug navigation item again on another double click', () => {
    const title = screen.getByText('Web-Verwaltung v2');
    doubleClick(title);
    vi.advanceTimersByTime(1000);
    doubleClick(title);

    expect(screen.queryByRole('button', { name: 'Debug' })).toBeNull();
  });

  it('ignores clicks on the title that are too far apart', () => {
    const title = screen.getByText('Web-Verwaltung v2');
    fireEvent.click(title);
    vi.advanceTimersByTime(1000);
    fireEvent.click(title);

    expect(screen.queryByRole('button', { name: 'Debug' })).toBeNull();
  });
});

describe('MenuBar active item', () => {
  function renderAt(path: string) {
    render(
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

  it('shows the debug item when the page is opened on /debug', () => {
    renderAt('/debug');

    expect(screen.getByRole('button', { name: 'Debug' })).toHaveClass(
      'MuiButton-contained',
    );
  });
});

describe('MenuBar sign out', () => {
  it('signs out when clicking "Abmelden"', () => {
    render(
      <MemoryRouter>
        <MenuBar />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Abmelden' })[0]);
    expect(signOut).toHaveBeenCalledOnce();
  });
});

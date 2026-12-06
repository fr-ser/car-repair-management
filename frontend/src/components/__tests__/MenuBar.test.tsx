import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import MenuBar from '../MenuBar';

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

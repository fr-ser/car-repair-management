import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import MenuBar from '../MenuBar';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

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

  it('opens the debug page on a double click on the title', () => {
    const title = screen.getByText('Web-Verwaltung v2');
    fireEvent.click(title);
    vi.advanceTimersByTime(200);
    fireEvent.click(title);
    expect(mockNavigate).toHaveBeenCalledWith('/debug');
  });

  it('ignores clicks on the title that are too far apart', () => {
    const title = screen.getByText('Web-Verwaltung v2');
    fireEvent.click(title);
    vi.advanceTimersByTime(1000);
    fireEvent.click(title);
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});

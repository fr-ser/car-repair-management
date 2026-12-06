import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import DebugPage from '../DebugPage';

describe('DebugPage', () => {
  it('links to the filtered logs for viewing and downloading', () => {
    render(<DebugPage />);

    fireEvent.change(screen.getByLabelText('Filter (Regex)'), {
      target: { value: 'error|warn' },
    });
    fireEvent.change(screen.getByLabelText('Ausschließen (Regex)'), {
      target: { value: 'scanner' },
    });
    fireEvent.change(screen.getByLabelText('Kontextzeilen'), {
      target: { value: '5' },
    });

    expect(screen.getByRole('link', { name: 'Anzeigen' })).toHaveAttribute(
      'href',
      '/api/logs?grep=error%7Cwarn&exclude=scanner&ignoreCase=true&context=5&tail=500',
    );
    expect(screen.getByRole('link', { name: 'Herunterladen' })).toHaveAttribute(
      'href',
      '/api/logs?grep=error%7Cwarn&exclude=scanner&ignoreCase=true&context=5&tail=500&download=true',
    );
  });
});

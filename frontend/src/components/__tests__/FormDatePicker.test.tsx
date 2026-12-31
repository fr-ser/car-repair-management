import { LocalizationProvider } from '@mui/x-date-pickers';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { render, screen } from '@testing-library/react';
import dayjs from 'dayjs';
import { describe, expect, it } from 'vitest';

import FormDatePicker from '../FormDatePicker';

function renderPicker(date: string, errorMessage?: string) {
  render(
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <FormDatePicker
        label="Date"
        field={{ value: dayjs(date), errorMessage }}
        onChange={() => {}}
      />
    </LocalizationProvider>,
  );
  return screen.getByRole('group', { name: 'Date' });
}

describe('FormDatePicker', () => {
  it('marks a date that the backend does not accept', () => {
    expect(renderPicker('2222-05-01')).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows the validation message of the form', () => {
    const picker = renderPicker('2026-05-01', 'Required');
    expect(picker).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Required')).toBeInTheDocument();
  });

  it('marks nothing for a valid date', () => {
    expect(renderPicker('2026-05-01')).toHaveAttribute('aria-invalid', 'false');
  });
});

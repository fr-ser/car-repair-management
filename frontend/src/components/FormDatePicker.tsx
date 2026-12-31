import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { Dayjs } from 'dayjs';

import { FormField } from '@/src/types/forms';
import { MAX_DATE, MIN_DATE } from '@/src/utils/dates';

type FormDatePickerProps = {
  label: string;
  field: FormField<Dayjs | null>;
  onChange: (value: Dayjs | null) => void;
  required?: boolean;
};

/** Date picker for a field of a form, with its validation message and the dates that the backend accepts */
export default function FormDatePicker({
  label,
  field,
  onChange,
  required,
}: FormDatePickerProps) {
  return (
    <DatePicker
      minDate={MIN_DATE}
      maxDate={MAX_DATE}
      label={label}
      value={field.value}
      onChange={onChange}
      slotProps={{
        textField: {
          fullWidth: true,
          required,
          // undefined keeps the picker's own check, e.g. of the earliest date
          error: field.errorMessage ? true : undefined,
          helperText: field.errorMessage,
        },
      }}
    />
  );
}

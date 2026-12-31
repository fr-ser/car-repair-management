import TextField, { TextFieldProps } from '@mui/material/TextField';

import { FormField } from '@/src/types/forms';

type FormTextFieldProps = Omit<
  TextFieldProps,
  'value' | 'onChange' | 'error' | 'helperText'
> & {
  field: FormField;
  onChange: (value: string) => void;
};

/** Text field for a field of a form, with its validation message */
export default function FormTextField({
  field,
  onChange,
  ...props
}: FormTextFieldProps) {
  return (
    <TextField
      fullWidth
      required={field.required}
      {...props}
      value={field.value}
      onChange={(event) => onChange(event.target.value)}
      error={!!field.errorMessage}
      helperText={field.errorMessage}
    />
  );
}

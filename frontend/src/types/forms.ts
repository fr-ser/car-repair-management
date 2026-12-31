/** A field of a form as the user edits it, e.g. a number as text */
export type FormField<Value = string> = {
  required?: true;
  value: Value;
  errorMessage?: string;
};

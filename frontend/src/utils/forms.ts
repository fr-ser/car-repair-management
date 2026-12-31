import dayjs from 'dayjs';

/**
 * The values of a form as text, without the validation messages.
 * Dates are written as `{"$date": "YYYY-MM-DD"}`, so they can be told apart from texts when reading them.
 */
export function serializeForm(form: unknown): string {
  return JSON.stringify(form, function (this: unknown, key, value) {
    if (key === 'errorMessage') return undefined;
    // "value" is already a string here, because dayjs has a toJSON method
    const original = (this as Record<string, unknown>)[key];
    return dayjs.isDayjs(original) && original.isValid()
      ? { $date: original.format('YYYY-MM-DD') }
      : value;
  });
}

/** The form with these validation messages and no others */
export function withErrors<
  Form extends Record<keyof Form, { errorMessage?: string }>,
>(form: Form, errors: Partial<Record<keyof Form, string>>): Form {
  const result = { ...form };
  for (const name of Object.keys(form) as (keyof Form)[]) {
    result[name] = { ...form[name], errorMessage: errors[name] };
  }
  return result;
}

import React from 'react';

import { serializeForm } from '@/src/utils/forms';

/** State of a form that knows whether it differs from the saved entity (or from an empty form) */
export default function useFormState<T>(getInitialForm: () => T) {
  const [formData, setFormData] = React.useState<T>(getInitialForm);
  const [savedForm, setSavedForm] = React.useState<T>(formData);

  const hasChanges = React.useMemo(
    () => serializeForm(formData) !== serializeForm(savedForm),
    [formData, savedForm],
  );

  const resetForm = React.useCallback((form: T) => {
    setFormData(form);
    setSavedForm(form);
  }, []);

  /** Changes a value that the user did not enter, so it does not count as a change */
  const prefillForm = React.useCallback((update: (form: T) => T) => {
    setFormData(update);
    setSavedForm(update);
  }, []);

  const markAsSaved = React.useCallback(
    () => setSavedForm(formData),
    [formData],
  );

  return {
    formData,
    setFormData,
    resetForm,
    prefillForm,
    hasChanges,
    markAsSaved,
  };
}

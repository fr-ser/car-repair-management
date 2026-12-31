import React from 'react';
import { useTranslation } from 'react-i18next';

import useFormState from '@/src/hooks/useFormState';
import { BackendClient } from '@/src/types/backend-contracts';
import { ClientForm, CreateClientRequest } from '@/src/types/clients';
import { withErrors } from '@/src/utils/forms';

const EMAIL_FORMAT = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;

function getFormFromClient(data?: BackendClient): ClientForm {
  return {
    firstName: {
      value: data?.firstName ?? '',
    },
    lastName: {
      value: data?.lastName ?? '',
    },
    company: {
      value: data?.company ?? '',
    },
    street: {
      value: data?.street ?? '',
    },
    postalCode: {
      value: data?.postalCode ?? '',
    },
    city: {
      value: data?.city ?? '',
    },
    landline: {
      value: data?.landline ?? '',
    },
    phoneNumber: {
      value: data?.phoneNumber ?? '',
    },
    email: {
      value: data?.email ?? '',
    },
    comment: {
      value: data?.comment ?? '',
    },
  };
}

export function useClientForm(data?: BackendClient) {
  const { t } = useTranslation();
  const { formData, setFormData, resetForm, hasChanges, markAsSaved } =
    useFormState<ClientForm>(() => getFormFromClient(data));

  const reloadForm = React.useCallback(
    (data?: BackendClient) => resetForm(getFormFromClient(data)),
    [resetForm],
  );

  const onFormInputChange = React.useCallback(
    (field: keyof ClientForm, value: string) => {
      setFormData((prev) => ({
        ...prev,
        [field]: { ...prev[field], value, errorMessage: undefined },
      }));
    },
    [setFormData],
  );

  /** Shows the errors in the form and returns whether there are none */
  const validate = React.useCallback((): boolean => {
    const errors: Partial<Record<keyof ClientForm, string>> = {};
    const email = formData.email.value;
    if (email && !EMAIL_FORMAT.test(email)) {
      errors.email = t('clients.invalidEmail');
    }
    setFormData(withErrors(formData, errors));
    return Object.keys(errors).length === 0;
  }, [formData, setFormData, t]);

  const getPayload = React.useCallback((): CreateClientRequest => {
    const isValid = validate();
    if (!isValid) {
      throw new Error(t('common.invalidForm'));
    }

    const result: CreateClientRequest = {};

    // Empty fields are sent as null, so clearing a field also clears it on update
    Object.entries(formData).forEach(([key, field]) => {
      result[key as keyof CreateClientRequest] = field.value || null;
    });

    return result;
  }, [formData, validate, t]);

  return {
    formData,
    hasChanges,
    markAsSaved,
    reloadForm,
    setFormData,
    onFormInputChange,
    validate,
    getPayload,
  };
}

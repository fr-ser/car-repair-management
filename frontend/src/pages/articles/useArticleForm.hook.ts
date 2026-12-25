import React from 'react';
import { useTranslation } from 'react-i18next';

import useFormState from '@/src/hooks/useFormState';
import { ArticleForm, CreateArticleRequest } from '@/src/types/articles';
import { BackendArticle } from '@/src/types/backend-contracts';
import { formatNumber, parseNumber } from '@/src/utils/numbers';

function getFormFromArticle(data?: BackendArticle): ArticleForm {
  return {
    id: { value: data?.id ?? '' },
    description: { value: data?.description ?? '' },
    price: {
      value: data?.price != null ? formatNumber(Number(data.price)) : '',
    },
    amount: {
      value: data?.amount != null ? formatNumber(Number(data.amount)) : '',
    },
  };
}

export function useArticleForm(data?: BackendArticle) {
  const { t } = useTranslation();
  const { formData, setFormData, resetForm, hasChanges, markAsSaved } =
    useFormState<ArticleForm>(() => getFormFromArticle(data));

  const reloadForm = React.useCallback(
    (data?: BackendArticle) => resetForm(getFormFromArticle(data)),
    [resetForm],
  );

  const onFormInputChange = React.useCallback(
    (field: keyof ArticleForm, value: string) => {
      setFormData((prev) => ({
        ...prev,
        [field]: { ...prev[field], value, errorMessage: undefined },
      }));
    },
    [setFormData],
  );

  const validate = React.useCallback((): boolean => {
    let isValid = true;
    const updated = { ...formData };

    if (!updated.id.value) {
      updated.id = { ...updated.id, errorMessage: t('common.requiredField') };
      isValid = false;
    } else {
      updated.id = { ...updated.id, errorMessage: undefined };
    }

    if (!updated.description.value) {
      updated.description = {
        ...updated.description,
        errorMessage: t('common.requiredField'),
      };
      isValid = false;
    } else {
      updated.description = { ...updated.description, errorMessage: undefined };
    }

    if (!updated.price.value) {
      updated.price = {
        ...updated.price,
        errorMessage: t('common.requiredField'),
      };
      isValid = false;
    } else {
      updated.price = { ...updated.price, errorMessage: undefined };
    }

    setFormData(updated);
    return isValid;
  }, [formData, setFormData, t]);

  const getPayload = React.useCallback((): CreateArticleRequest => {
    const isValid = validate();
    if (!isValid) {
      throw new Error(t('common.invalidForm'));
    }

    const priceNumber = parseNumber(formData.price.value);
    const payload: CreateArticleRequest = {
      id: formData.id.value,
      description: formData.description.value,
      price:
        priceNumber != null ? priceNumber.toString() : formData.price.value,
    };

    // An empty amount is sent as null, so clearing it also clears it on update
    payload.amount = null;
    if (formData.amount.value) {
      const amountNumber = parseNumber(formData.amount.value);
      payload.amount =
        amountNumber != null ? amountNumber.toString() : formData.amount.value;
    }

    return payload;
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

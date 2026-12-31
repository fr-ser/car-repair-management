import dayjs from 'dayjs';
import React from 'react';
import { useTranslation } from 'react-i18next';

import useFormState from '@/src/hooks/useFormState';
import { BackendCar } from '@/src/types/backend-contracts';
import { CarForm, CreateCarRequest } from '@/src/types/cars';
import { withErrors } from '@/src/utils/forms';
import { formatNumber, parseNumber } from '@/src/utils/numbers';

const TIRES_FORMAT = /^\d{3}\/\d{2} R\d{2}C? \d{2,3}[A-Z]( RF)?$/;

function getFormFromCar(data?: BackendCar, initialClientId?: number): CarForm {
  return {
    licensePlate: {
      required: true,
      value: data?.licensePlate ?? '',
    },
    model: {
      required: true,
      value: data?.model ?? '',
    },
    manufacturer: {
      required: true,
      value: data?.manufacturer ?? '',
    },
    firstRegistration: {
      value: data?.firstRegistration ? dayjs(data.firstRegistration) : null,
    },
    color: {
      value: data?.color ?? '',
    },
    engineCapacity: {
      value: data?.engineCapacity ?? '',
    },
    comment: {
      value: data?.comment ?? '',
    },
    fuelType: {
      value: data?.fuelType ?? '',
    },
    enginePower: {
      value: data?.enginePower ?? '',
    },
    oilChangeDate: {
      value: data?.oilChangeDate ? dayjs(data.oilChangeDate) : null,
    },
    oilChangeKm: {
      value: formatNumber(data?.oilChangeKm, { undefinedAs: '' }),
    },
    tires: {
      value: data?.tires ?? '',
    },
    inspectionDate: {
      value: data?.inspectionDate ? dayjs(data.inspectionDate) : null,
    },
    vin: {
      value: data?.vin ?? '',
    },
    timingBeltKm: {
      value: formatNumber(data?.timingBeltKm, { undefinedAs: '' }),
    },
    timingBeltDate: {
      value: data?.timingBeltDate ? dayjs(data.timingBeltDate) : null,
    },
    documentField2: {
      value: data?.documentField2 ?? '',
    },
    documentField3: {
      value: data?.documentField3 ?? '',
    },
    clientId: {
      // an existing car without an owner must not get one
      value: data ? data.clientId : (initialClientId ?? null),
    },
  };
}

function toApiDate(date: dayjs.Dayjs | null): string | null {
  return date?.format('YYYY-MM-DD') ?? null;
}

export function useCarForm(data?: BackendCar) {
  const { t } = useTranslation();
  const { formData, setFormData, resetForm, hasChanges, markAsSaved } =
    useFormState<CarForm>(() => getFormFromCar(data));

  /** Resets the form to the car, or to a new one with the initial owner */
  const reloadForm = React.useCallback(
    (data?: BackendCar, initialClientId?: number) => {
      resetForm(getFormFromCar(data, initialClientId));
    },
    [resetForm],
  );

  const onFormInputChange = React.useCallback(
    (field: keyof CarForm, value: string | number | dayjs.Dayjs | null) => {
      setFormData((prev) => ({
        ...prev,
        [field]: { ...prev[field], value, errorMessage: undefined },
      }));
    },
    [setFormData],
  );

  /** Shows the errors in the form and returns whether there are none */
  const validate = React.useCallback((): boolean => {
    const errors: Partial<Record<keyof CarForm, string>> = {};
    for (const name of ['licensePlate', 'manufacturer', 'model'] as const) {
      if (!formData[name].value) errors[name] = t('common.fieldRequired');
    }
    const tires = formData.tires.value;
    if (tires && !TIRES_FORMAT.test(tires)) {
      errors.tires = t('cars.invalidTires', { example: '195/60 R16 93H' });
    }
    setFormData(withErrors(formData, errors));
    return Object.keys(errors).length === 0;
  }, [formData, setFormData, t]);

  const getPayload = React.useCallback((): CreateCarRequest => {
    if (!validate()) {
      throw new Error(t('common.invalidForm'));
    }

    // Empty fields are sent as null, so clearing a field also clears it on update
    return {
      licensePlate: formData.licensePlate.value,
      model: formData.model.value,
      manufacturer: formData.manufacturer.value,
      firstRegistration: toApiDate(formData.firstRegistration.value),
      color: formData.color.value || null,
      engineCapacity: formData.engineCapacity.value || null,
      comment: formData.comment.value || null,
      fuelType: formData.fuelType.value || null,
      enginePower: formData.enginePower.value || null,
      oilChangeDate: toApiDate(formData.oilChangeDate.value),
      oilChangeKm: parseNumber(formData.oilChangeKm.value),
      tires: formData.tires.value || null,
      inspectionDate: toApiDate(formData.inspectionDate.value),
      vin: formData.vin.value || null,
      timingBeltKm: parseNumber(formData.timingBeltKm.value),
      timingBeltDate: toApiDate(formData.timingBeltDate.value),
      documentField2: formData.documentField2.value || null,
      documentField3: formData.documentField3.value || null,
      clientId: formData.clientId.value,
    };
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

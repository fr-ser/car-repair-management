import dayjs from 'dayjs';
import React from 'react';
import { useTranslation } from 'react-i18next';

import useFormState from '@/src/hooks/useFormState';
import { BackendCar } from '@/src/types/backend-contracts';
import { CarForm, CreateCarRequest } from '@/src/types/cars';
import { formatNumber, parseNumber } from '@/src/utils/numbers';

const dateFields = [
  'firstRegistration',
  'oilChangeDate',
  'inspectionDate',
  'timingBeltDate',
];

const numberFields = ['timingBeltKm', 'oilChangeKm'];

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
    (field: keyof CarForm, value: string | number | Date | null) => {
      let formattedValue;
      if (value instanceof Date) {
        formattedValue = dayjs(value);
      } else {
        formattedValue = value;
      }

      setFormData((prev) => ({
        ...prev,
        [field]: { ...prev[field], value: formattedValue },
      }));
    },
    [setFormData],
  );

  const validate = React.useCallback((): boolean => {
    let isValid = true;
    Object.entries(formData).forEach(([fieldName, field]) => {
      field.errorMessage = undefined;
      switch (fieldName) {
        case 'tires':
          if (field.value) {
            const tirePattern = /^\d{3}\/\d{2} R\d{2}C? \d{2,3}[A-Z]( RF)?$/;
            if (!tirePattern.test(field.value)) {
              field.errorMessage = t('cars.invalidTires', {
                example: '195/60 R16 93H',
              });
              isValid = false;
            }
          }
          break;
        default:
          if (field.required && (field.value === '' || field.value === null)) {
            field.errorMessage = t('common.fieldRequired');
            isValid = false;
          }
          break;
      }
    });
    return isValid;
  }, [formData, t]);

  const getPayload = React.useCallback((): CreateCarRequest => {
    const isValid = validate();
    if (!isValid) {
      throw new Error(t('common.invalidForm'));
    }

    const result: CreateCarRequest = {
      licensePlate: formData.licensePlate.value as string,
      model: formData.model.value as string,
      manufacturer: formData.manufacturer.value as string,
    };

    // Empty fields are sent as null, so clearing a field also clears it on update
    Object.entries(formData).forEach(([key, field]) => {
      if (key === 'clientId') {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (result as any)[key] = field.value as number | null;
        return;
      }
      if (!field.value) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (result as any)[key] = null;
      } else if (dateFields.includes(key)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (result as any)[key] = field.value.format('YYYY-MM-DD');
      } else if (numberFields.includes(key)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (result as any)[key] = parseNumber(field.value);
      } else {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (result as any)[key] = field.value;
      }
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

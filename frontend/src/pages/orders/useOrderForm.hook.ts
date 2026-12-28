import dayjs from 'dayjs';
import React from 'react';
import { useTranslation } from 'react-i18next';

import useFormState from '@/src/hooks/useFormState';
import { BackendOrderWithPositions } from '@/src/types/backend-contracts';
import {
  CreateOrderRequest,
  ORDER_STATUS,
  OrderForm,
  OrderStatus,
  PaymentMethod,
  PositionField,
  PositionFormRow,
  PositionType,
} from '@/src/types/orders';
import { invoiceLineNet } from '@/src/utils/helpers';
import { formatNumber, parseNumber } from '@/src/utils/numbers';

function computeNetSum(row: PositionFormRow): number {
  if (row.type !== 'item') return 0;
  const price = parseNumber(row.pricePerUnit.value) ?? 0;
  const amount = parseNumber(row.amount.value) ?? 0;
  const discount = parseNumber(row.discount.value || '0') ?? 0;
  // the same rounding per line as on the invoice
  return [price, amount, discount].every(Number.isFinite)
    ? invoiceLineNet(price, amount, discount)
    : 0;
}

// crypto.randomUUID() requires a secure context (HTTPS) — unavailable when accessing via plain HTTP on the local network
function generatePositionId(): string {
  return `new-${Date.now()}-${Math.random()}`;
}

function makeEmptyPosition(type: PositionType): PositionFormRow {
  return {
    id: generatePositionId(),
    type,
    text: { value: '' },
    articleId: { value: '' },
    description: { value: '' },
    pricePerUnit: { value: '' },
    amount: { value: '' },
    discount: { value: '' },
    netSum: 0,
  };
}

function positionFromBackend(
  pos: BackendOrderWithPositions['positions'][number],
): PositionFormRow {
  const row: PositionFormRow = {
    id: String(pos.id),
    type: pos.type as PositionType,
    text: { value: pos.text ?? '' },
    articleId: { value: pos.articleId ?? '' },
    description: { value: pos.description ?? '' },
    pricePerUnit: {
      value:
        pos.pricePerUnit != null ? formatNumber(Number(pos.pricePerUnit)) : '',
    },
    amount: {
      value: pos.amount != null ? formatNumber(Number(pos.amount)) : '',
    },
    discount: {
      value: pos.discount != null ? formatNumber(Number(pos.discount)) : '',
    },
  };
  row.netSum = computeNetSum(row);
  return row;
}

type InitialOrderValues = { carId?: number; clientId?: number };

function getFormFromOrder(
  data?: BackendOrderWithPositions,
  initial: InitialOrderValues = {},
): OrderForm {
  return {
    title: { value: data?.title ?? '' },
    description: { value: data?.description ?? '' },
    orderDate: { value: data?.orderDate ? dayjs(data.orderDate) : null },
    kmStand: {
      value: data?.kmStand != null ? formatNumber(Number(data.kmStand)) : '',
    },
    status: {
      value: (data?.status as OrderStatus) ?? ORDER_STATUS.IN_PROGRESS,
    },
    paymentMethod: {
      value: (data?.paymentMethod as PaymentMethod | '') ?? '',
    },
    paymentDueDate: {
      value: data?.paymentDueDate ? dayjs(data.paymentDueDate) : null,
    },
    carId: { value: data?.carId ?? initial.carId ?? null },
    clientId: { value: data?.clientId ?? initial.clientId ?? null },
    positions: (data?.positions ?? []).map(positionFromBackend),
  };
}

/** Converts a number as the user enters it to the format of the API */
function toApiNumber(value: string): string | undefined {
  return parseNumber(value)?.toString();
}

export function useOrderForm(data?: BackendOrderWithPositions) {
  const { t } = useTranslation();
  const {
    formData,
    setFormData,
    resetForm,
    prefillForm,
    hasChanges,
    markAsSaved,
  } = useFormState<OrderForm>(() => getFormFromOrder(data));

  /** Resets the form to the order, or to the initial values of a new one */
  const reloadForm = React.useCallback(
    (data?: BackendOrderWithPositions, initial?: InitialOrderValues) => {
      resetForm(getFormFromOrder(data, initial));
    },
    [resetForm],
  );

  /** Fills in the only car of the client, which does not count as a change by the user */
  const prefillCar = React.useCallback(
    (carId: number) =>
      prefillForm((prev) => ({ ...prev, carId: { value: carId } })),
    [prefillForm],
  );

  const onFormInputChange = React.useCallback(
    (
      field: keyof Omit<OrderForm, 'positions'>,
      value: string | number | dayjs.Dayjs | null,
    ) => {
      setFormData((prev) => ({
        ...prev,
        [field]: { ...prev[field], value, errorMessage: undefined },
      }));
    },
    [setFormData],
  );

  const addHeading = React.useCallback(() => {
    setFormData((prev) => ({
      ...prev,
      positions: [...prev.positions, makeEmptyPosition('heading')],
    }));
  }, [setFormData]);

  const addItem = React.useCallback(() => {
    setFormData((prev) => ({
      ...prev,
      positions: [...prev.positions, makeEmptyPosition('item')],
    }));
  }, [setFormData]);

  const updatePosition = React.useCallback(
    (index: number, field: PositionField, value: string) => {
      setFormData((prev) => {
        const positions = [...prev.positions];
        const row = { ...positions[index], [field]: { value } };
        row.netSum = computeNetSum(row);
        positions[index] = row;
        return { ...prev, positions };
      });
    },
    [setFormData],
  );

  const movePosition = React.useCallback(
    (index: number, direction: 'up' | 'down') => {
      setFormData((prev) => {
        const positions = [...prev.positions];
        const targetIndex = direction === 'up' ? index - 1 : index + 1;
        if (targetIndex < 0 || targetIndex >= positions.length) return prev;
        [positions[index], positions[targetIndex]] = [
          positions[targetIndex],
          positions[index],
        ];
        return { ...prev, positions };
      });
    },
    [setFormData],
  );

  const removePosition = React.useCallback(
    (index: number) => {
      setFormData((prev) => ({
        ...prev,
        positions: prev.positions.filter((_, i) => i !== index),
      }));
    },
    [setFormData],
  );

  /** Shows the errors in the form and returns whether there are none */
  const validate = React.useCallback((): boolean => {
    let isValid = true;
    function check<Field extends { errorMessage?: string }>(
      field: Field,
      errorMessage: string | false | undefined,
    ): Field {
      if (errorMessage) isValid = false;
      return { ...field, errorMessage: errorMessage || undefined };
    }

    const requiredField = t('common.requiredField');
    const invalidNumber = t('orders.positions.invalidNumber');
    const isInvalidNumber = (value: string) =>
      !!value && !Number.isFinite(parseNumber(value));

    const positions = formData.positions.map((pos) => {
      if (pos.type !== 'item') return pos;
      const discount = parseNumber(pos.discount.value) ?? 0;
      return {
        ...pos,
        pricePerUnit: check(
          pos.pricePerUnit,
          isInvalidNumber(pos.pricePerUnit.value) && invalidNumber,
        ),
        amount: check(
          pos.amount,
          isInvalidNumber(pos.amount.value) && invalidNumber,
        ),
        discount: check(
          pos.discount,
          isInvalidNumber(pos.discount.value)
            ? invalidNumber
            : (discount < 0 || discount > 100) &&
                t('orders.positions.discountRange'),
        ),
      };
    });

    setFormData({
      ...formData,
      title: check(formData.title, !formData.title.value && requiredField),
      orderDate: check(
        formData.orderDate,
        !formData.orderDate.value?.isValid() && requiredField,
      ),
      carId: check(
        formData.carId,
        formData.carId.value == null && requiredField,
      ),
      clientId: check(
        formData.clientId,
        formData.clientId.value == null && requiredField,
      ),
      positions,
    });
    return isValid;
  }, [formData, setFormData, t]);

  const getPayload = React.useCallback((): CreateOrderRequest => {
    if (!validate()) {
      throw new Error(t('common.invalidForm'));
    }

    return {
      title: formData.title.value,
      orderDate: formData.orderDate.value!.format('YYYY-MM-DD'),
      carId: formData.carId.value!,
      clientId: formData.clientId.value!,
      status: formData.status.value || undefined,
      // Empty fields are sent as null, so clearing a field also clears it on update
      description: formData.description.value || null,
      kmStand: toApiNumber(formData.kmStand.value) ?? null,
      paymentMethod: formData.paymentMethod.value || null,
      paymentDueDate: formData.paymentDueDate.value?.isValid()
        ? formData.paymentDueDate.value.format('YYYY-MM-DD')
        : null,
      positions: formData.positions.map((pos, sortOrder) =>
        pos.type === 'heading'
          ? { type: pos.type, sortOrder, text: pos.text.value || undefined }
          : {
              type: pos.type,
              sortOrder,
              articleId: pos.articleId.value || undefined,
              description: pos.description.value || undefined,
              pricePerUnit: toApiNumber(pos.pricePerUnit.value),
              amount: toApiNumber(pos.amount.value),
              discount: toApiNumber(pos.discount.value),
            },
      ),
    };
  }, [formData, validate, t]);

  return {
    formData,
    hasChanges,
    markAsSaved,
    setFormData,
    reloadForm,
    prefillCar,
    onFormInputChange,
    addHeading,
    addItem,
    updatePosition,
    movePosition,
    removePosition,
    validate,
    getPayload,
  };
}

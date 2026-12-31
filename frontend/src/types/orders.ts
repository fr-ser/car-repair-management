import dayjs from 'dayjs';

import { FormField } from './forms';

export const ORDER_STATUS = {
  IN_PROGRESS: 'in_progress',
  DONE: 'done',
  CANCELLED: 'cancelled',
} as const;
export type OrderStatus = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS];

export const PAYMENT_METHOD = {
  CASH: 'cash',
  BANK_TRANSFER: 'bank_transfer',
} as const;
export type PaymentMethod =
  (typeof PAYMENT_METHOD)[keyof typeof PAYMENT_METHOD];
export type PositionType = 'heading' | 'item';

export type CreateOrderPositionRequest = {
  type: PositionType;
  sortOrder: number;
  text?: string;
  articleId?: string;
  description?: string;
  pricePerUnit?: string;
  amount?: string;
  discount?: string;
};

export type CreateOrderRequest = {
  title: string;
  orderDate: string;
  carId: number;
  clientId: number;
  status?: OrderStatus;
  description?: string | null;
  kmStand?: string | null;
  paymentMethod?: PaymentMethod | null;
  paymentDueDate?: string | null;
  positions?: CreateOrderPositionRequest[];
};

export type UpdateOrderRequest = Partial<CreateOrderRequest>;

export type PositionFormRow = {
  id: string;
  type: PositionType;
  // heading
  text: FormField;
  // item
  articleId: FormField;
  description: FormField;
  pricePerUnit: FormField;
  amount: FormField;
  discount: FormField;
  netSum?: number; // computed, not sent to backend
};

/** The fields of a position that the user enters */
export type PositionField = Exclude<
  keyof PositionFormRow,
  'id' | 'type' | 'netSum'
>;

export type OrderForm = {
  title: FormField;
  description: FormField;
  orderDate: FormField<dayjs.Dayjs | null>;
  kmStand: FormField;
  status: FormField<OrderStatus | ''>;
  paymentMethod: FormField<PaymentMethod | ''>;
  paymentDueDate: FormField<dayjs.Dayjs | null>;
  carId: FormField<number | null>;
  clientId: FormField<number | null>;
  positions: PositionFormRow[];
};

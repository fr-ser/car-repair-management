import { z } from 'zod';

import {
  OrderStatus,
  PaymentMethod,
  PositionType,
} from '@/src/orders/order.dto';

// The input of the tools that change data, as the assistants see it. The DTOs of the API check the values.
// The objects are strict, so an assistant learns about a misspelled field instead of losing its value.

const text = () => z.string().nullish();
const date = () => z.iso.date();
const decimal = (meaning: string) =>
  z.string().describe(`${meaning}, a decimal number with a dot, e.g. "12.50"`);

export const clientFields = z.strictObject({
  firstName: text(),
  lastName: text(),
  company: text(),
  email: text(),
  landline: text(),
  phoneNumber: text().describe('The mobile number'),
  street: text().describe('With the house number'),
  postalCode: text(),
  city: text(),
  birthday: date().nullish(),
  comment: text(),
});

export const carFields = z.strictObject({
  licensePlate: z.string(),
  manufacturer: z.string(),
  model: z.string(),
  clientId: z
    .number()
    .int()
    .nullish()
    .describe('The "id" of the client who owns the car, not its number'),
  vin: text(),
  firstRegistration: date().nullish(),
  color: text(),
  fuelType: text(),
  engineCapacity: text(),
  enginePower: text(),
  tires: text().describe('E.g. "195/60 R16 93H" or "205/75 R16C 113R"'),
  inspectionDate: date().nullish().describe('The next main inspection (TÜV)'),
  oilChangeDate: date().nullish(),
  oilChangeKm: z.number().nullish(),
  timingBeltDate: date().nullish(),
  timingBeltKm: z.number().nullish(),
  documentField2: text().describe('Field 2 of the vehicle registration'),
  documentField3: text().describe('Field 3 of the vehicle registration'),
  comment: text(),
});

export const articleFields = z.strictObject({
  description: z.string(),
  price: decimal('The net price per unit in euros'),
  amount: decimal('The amount in stock').nullish(),
});

const position = z.strictObject({
  type: z
    .enum(PositionType)
    .describe('A heading only has a "text", an item all other fields'),
  text: text().describe('The text of a heading'),
  articleId: text().describe(
    'The "id" of an article, whose stock then follows the order',
  ),
  description: text().describe(
    'Printed on the invoice; also needed with an articleId, usually the description of the article',
  ),
  pricePerUnit: decimal(
    'The net price in euros; also needed with an articleId, usually the price of the article',
  ).nullish(),
  amount: decimal('The quantity').nullish(),
  discount: decimal('The discount in percent, from 0 to 100').nullish(),
});

export const orderFields = z.strictObject({
  title: z.string(),
  description: text(),
  orderDate: date(),
  carId: z.number().int().describe('The "id" of the car, not its number'),
  clientId: z
    .number()
    .int()
    .describe(
      'The "id" of the client who gets the invoice, usually the owner of the car',
    ),
  kmStand: decimal('The mileage of the car in km').nullish(),
  status: z
    .enum(OrderStatus)
    .optional()
    .describe('Not maintained by the shop, except "cancelled"'),
  paymentMethod: z.enum(PaymentMethod).nullish(),
  paymentDueDate: date().nullish(),
  positions: z
    .array(position)
    .optional()
    .describe('In the order in which they are printed'),
});

/** The positions as the API expects them, which numbers them */
export function withSortOrder<
  Order extends { positions?: z.output<typeof position>[] },
>(order: Order) {
  return {
    ...order,
    positions: order.positions?.map((fields, sortOrder) => ({
      ...fields,
      sortOrder,
    })),
  };
}

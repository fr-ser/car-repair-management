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

/** Only for tools that create a record: without it, they refuse a possible duplicate */
export const confirmedNew = z
  .boolean()
  .optional()
  .describe(
    'Leave it out at first. Only true if this tool refused because of possible duplicates and the user, whom you showed them, said that this is another one.',
  );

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
  oilChangeDate: date()
    .nullish()
    .describe('When the last oil change was, not when the next one is due'),
  oilChangeKm: z
    .number()
    .nullish()
    .describe('The mileage in km at the last oil change'),
  timingBeltDate: date()
    .nullish()
    .describe('When the timing belt was last changed, not when it is due'),
  timingBeltKm: z
    .number()
    .nullish()
    .describe('The mileage in km when the timing belt was last changed'),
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
    .describe(
      'A heading only has a "text", an item all other fields and needs a "description"',
    ),
  text: text().describe('The text of a heading'),
  articleId: text().describe(
    'The "id" of the article, whose stock then follows the order: always use it if an article fits. Else the part number of a part that is no article. Leave it out if it is unknown, never make one up.',
  ),
  description: text().describe(
    'Printed on the invoice, so in correct German; also needed with an articleId, usually the description of the article. Details of the work can follow it.',
  ),
  pricePerUnit: decimal(
    'The net price of one unit in euros, before the discount; also needed with an articleId, usually the latest price',
  ).nullish(),
  amount: decimal(
    'The quantity; for labor ask the user, as its unit is not always an hour',
  ).nullish(),
  discount: decimal('The discount in percent, from 0 to 100').nullish(),
});

/** A position of an order that is changed: a stored one, given by its id, or a new one */
export const changedPosition = position.partial().extend({
  id: z
    .number()
    .int()
    .optional()
    .describe(
      'The "id" of a stored position, whose missing fields stay unchanged; without it, the position is new and needs a type',
    ),
});

export const orderFields = z.strictObject({
  title: z
    .string()
    .describe(
      'The kind of work and the last name or company of the client, e.g. "Reparatur / Müller", "Service / Müller" or, if only parts are sold, "Verkauft / Müller"',
    ),
  description: text().describe('Internal notes, not printed on the invoice'),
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
  paymentMethod: z
    .enum(PaymentMethod)
    .nullish()
    .describe('Printed on the invoice, so ask for it: "bar" or "Überweisung"'),
  paymentDueDate: date().nullish(),
  positions: z
    .array(position)
    .optional()
    .describe('In the order in which they are printed'),
});

export const newOrderFields = orderFields.extend({
  orderDate: date()
    .optional()
    .describe('Leave it out for today, unless the user names a date'),
  confirmedNew,
});

export const documentFields = z.strictObject({
  orderId: z.number().int().describe('The "id" of the order, not its number'),
  documentDate: date()
    .optional()
    .describe(
      'The date on the document, by default that of the order. Its year and month are part of the document number.',
    ),
});

export const orderChanges = orderFields.partial().extend({
  positions: z
    .array(changedPosition)
    .optional()
    .describe(
      'All positions in the order in which they are printed, the unchanged ones with only their "id". Leave it out to change none.',
    ),
  removedPositionIds: z
    .array(z.number().int())
    .optional()
    .describe(
      'The ids of the positions to remove, only if the user asked for it',
    ),
});

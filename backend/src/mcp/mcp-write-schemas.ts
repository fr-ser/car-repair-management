import { z } from 'zod';

import {
  OrderStatus,
  PaymentMethod,
  PositionType,
} from '@/src/orders/order.dto';

import { id, integer } from './mcp-tools';

// The input of the tools that change data, as the assistants see it. The DTOs of the API check the values.
// The objects are strict, so an assistant learns about a misspelled field instead of losing its value.

const text = () => z.string().nullish();
/** Without the long pattern that zod adds to the schema, as the "format" says the same; the value is still checked */
const date = () => z.iso.date().meta({ pattern: undefined });
const decimal = (meaning: string) =>
  z.string().describe(`${meaning}, e.g. "12.50"`);

/** Only for tools that create a record: without it, they refuse a possible duplicate */
export const confirmedNew = z
  .boolean()
  .optional()
  .describe(
    'Only true if this tool refused because of possible duplicates and the user, whom you showed them, said that this is another one',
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
  clientId: id('client who owns the car').nullish(),
  vin: text(),
  firstRegistration: date().nullish(),
  color: text(),
  fuelType: text(),
  engineCapacity: text(),
  enginePower: text(),
  tires: text().describe('E.g. "195/60 R16 93H" or "205/75 R16C 113R"'),
  inspectionDate: date().nullish().describe('The next inspection (TÜV)'),
  oilChangeDate: date()
    .nullish()
    .describe('The last oil change, not the next one'),
  oilChangeKm: z.number().nullish().describe('In km, at the last oil change'),
  timingBeltDate: date()
    .nullish()
    .describe('The last change of the timing belt, not the next one'),
  timingBeltKm: z
    .number()
    .nullish()
    .describe('In km, at the last change of the timing belt'),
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
    'The "id" of the article that fits, whose stock then follows the order, else the part number. Leave it out if it is unknown, never make one up.',
  ),
  description: text().describe(
    'Printed on the invoice, so in correct German. Also needed with an articleId: usually the description of the article, which details of the work can follow.',
  ),
  pricePerUnit: decimal(
    'The net price per unit in euros, before the discount; also needed with an articleId',
  ).nullish(),
  amount: decimal('The quantity; ask the user for that of labor').nullish(),
  discount: decimal('The discount in percent, from 0 to 100').nullish(),
});

/** A position of an order that is changed: a stored one, given by its id, or a new one */
export const changedPosition = position.partial().extend({
  id: integer()
    .optional()
    .describe(
      'Of a stored position, whose missing fields stay unchanged; without it, the position is new and needs a type',
    ),
});

export const orderFields = z.strictObject({
  title: z
    .string()
    .describe(
      'The kind of work and the name of the client, e.g. "Reparatur / Müller", "Service / Müller" or, if only parts are sold, "Verkauft / Müller"',
    ),
  description: text().describe('Internal notes, not printed on the invoice'),
  orderDate: date(),
  carId: id('car'),
  clientId: integer().describe(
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
    .describe('Printed on the invoice: "bar" or "Überweisung"'),
  paymentDueDate: date().nullish(),
  positions: z
    .array(position)
    .optional()
    .describe('In the order in which they are printed'),
});

export const newOrderFields = orderFields.extend({
  orderDate: date().optional().describe('By default today'),
  confirmedNew,
});

export const documentFields = z.strictObject({
  orderId: id('order'),
  documentDate: date()
    .optional()
    .describe(
      'By default that of the order. Its year and month are part of the document number.',
    ),
});

export const orderChanges = orderFields.partial().extend({
  positions: z
    .array(changedPosition)
    .optional()
    .describe(
      'All positions in the order in which they are printed, the unchanged ones with only their "id"',
    ),
  removedPositionIds: z
    .array(integer())
    .optional()
    .describe('Only if the user asked to remove them'),
});

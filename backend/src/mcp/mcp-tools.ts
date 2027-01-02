import { z } from 'zod';

import { positionTotals } from '@/src/common/invoice-calculations';
import { DocumentsService } from '@/src/documents/documents.service';
import { Connection } from '@/src/oauth/oauth.dto';
import { OrdersService } from '@/src/orders/orders.service';

// What the reading and the writing tools have in common

/** What the tools create, for the log and for deleting it again */
export const RECORDS = [
  'client',
  'car',
  'article',
  'order',
  'offer',
  'invoice',
] as const;
export type RecordType = (typeof RECORDS)[number];

export type ToolConfig<Input extends z.ZodObject> = {
  /** Shown to the user, so in German */
  title: string;
  description: string;
  inputSchema: Input;
};

export type WriteToolConfig<Input extends z.ZodObject> = ToolConfig<Input> & {
  /** What the tool saves */
  record: RecordType;
  /**
   * `update` replaces stored values and `issue` creates a legal document, so assistants should ask the user first;
   * only `update` can be repeated without a further effect
   */
  change: 'create' | 'update' | 'issue';
};

/** Registers a tool that only reads */
export type AddTool = <Input extends z.ZodObject>(
  name: string,
  config: ToolConfig<Input>,
  read: (
    input: z.output<Input>,
    /** The connection of the assistant that calls the tool */
    connection: Connection,
  ) => Promise<unknown>,
) => void;

/** Registers a tool that changes data */
export type AddWriteTool = <Input extends z.ZodObject>(
  name: string,
  config: WriteToolConfig<Input>,
  write: (
    input: z.output<Input>,
  ) => Promise<{ id: number | string; createdAt: Date }>,
) => void;

/** Without the limits of safe integers, which zod adds to the schema and assistants do not need */
export const integer = () =>
  z.int().meta({ minimum: undefined, maximum: undefined });

export const id = (of: string) =>
  integer().describe(`The "id" of the ${of}, not its number`);

export type StoredOrder = Awaited<ReturnType<OrdersService['findOne']>>;

/** Adds the amounts of the PDF, so that assistants do not calculate them on their own */
const withTotals = <
  Record extends { positions: Parameters<typeof positionTotals>[0] },
>(
  record: Record,
  isoDate: string,
) => ({ ...record, totals: positionTotals(record.positions, isoDate) });

/** `baseUrl` is the address of the web interface */
export function describeOrder(order: StoredOrder, baseUrl: string) {
  return {
    ...withTotals(order, order.orderDate),
    url: `${baseUrl}/orders/${order.id}`,
  };
}

/** `baseUrl` is the address of the web interface */
export function describeDocument(
  document: Awaited<ReturnType<DocumentsService['findOne']>>,
  baseUrl: string,
) {
  return {
    ...withTotals(document, document.documentDate),
    url: `${baseUrl}/documents/${document.id}`,
  };
}

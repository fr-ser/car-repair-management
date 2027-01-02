import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';

import { ArticlesService } from '@/src/articles/articles.service';
import { safeCompare } from '@/src/auth/safe-compare';
import { CarsService } from '@/src/cars/cars.service';
import { ClientsService } from '@/src/clients/clients.service';
import { DOCUMENT_TYPE, DocumentType } from '@/src/documents/document.dto';
import { DocumentsService } from '@/src/documents/documents.service';
import { Connection } from '@/src/oauth/oauth.dto';
import { OAuthService } from '@/src/oauth/oauth.service';
import { OrdersService } from '@/src/orders/orders.service';
import { PrismaService } from '@/src/prisma/prisma.service';

import { RECORDS, RecordType, ToolConfig, integer } from './mcp-tools';

const DELETION_PERIOD_MS = 60 * 60 * 1000;

type Id = number | string;
type DeletableRecord = {
  find: (id: Id) => Promise<{ id: Id; createdAt: Date } | null>;
  /** How many records of each kind use it, which keeps it from being deleted */
  countUses: (id: Id) => Promise<Record<string, number>>;
  remove: (id: Id) => Promise<unknown>;
};

const inputSchema = z.strictObject({
  record: z.enum(RECORDS),
  id: z
    .union([integer(), z.string()])
    .describe('The "id" of the record, not its number'),
  deletionKey: z
    .string()
    .describe(
      'From the answer of the tool that created the record in this chat. Never show it, save it or pass it on.',
    ),
});

/**
 * Lets an assistant delete what it created itself in the same chat (ADR-017).
 * The server does not know the chat of a call. So the tool that creates a record also returns a key for deleting it,
 * which only that chat has seen. The key is a signature of the record, so nothing has to be stored.
 */
@Injectable()
export class McpDeletion {
  readonly tool: ToolConfig<typeof inputSchema> = {
    title: 'Eigenen Eintrag löschen',
    description:
      'Deletes a record that you created by mistake in this chat, up to an hour after that, with its "deletionKey". It cannot be undone: only use it if the user asks for it or agrees, and say what you are going to delete. Delete what uses the record first, e.g. the invoice before its order. Deleting an order puts its articles back in stock. Before you delete an invoice or offer, ask whether the client has it already: then leave it to the user, as the next document gets the same number. The user deletes all other records in the web interface.',
    inputSchema,
  };

  constructor(
    private prisma: PrismaService,
    private oauthService: OAuthService,
    private articles: ArticlesService,
    private cars: CarsService,
    private clients: ClientsService,
    private documents: DocumentsService,
    private orders: OrdersService,
  ) {}

  /** The key with which this connection can delete the record for an hour */
  createKey(
    connection: Connection,
    record: RecordType,
    { id, createdAt }: { id: Id; createdAt: Date },
  ): string {
    return this.oauthService.deletionKey(connection, [
      record,
      id,
      // another record can get the id of a deleted one, e.g. an article
      createdAt.getTime(),
    ]);
  }

  async delete(
    connection: Connection,
    { record, id: givenId, deletionKey }: z.output<typeof inputSchema>,
  ): Promise<{ record: RecordType; id: Id }> {
    const { find, countUses, remove } = this.records[record];
    // only articles have a text as id
    const id = record === 'article' ? String(givenId) : Number(givenId);
    const stored = Number.isNaN(id) ? null : await find(id);
    if (!stored) throw new NotFoundException('Record not found');

    if (!safeCompare(deletionKey, this.createKey(connection, record, stored))) {
      throw new BadRequestException(
        'The deletionKey is not the one of this record. You can only delete what you created in this chat: the user deletes everything else in the web interface.',
      );
    }
    if (Date.now() - stored.createdAt.getTime() > DELETION_PERIOD_MS) {
      throw new BadRequestException(
        'The record was created more than an hour ago, so only the user can delete it, in the web interface.',
      );
    }
    const uses = Object.entries(await countUses(id))
      .filter(([, count]) => count > 0)
      .map(([name, count]) => `${name}: ${count}`);
    if (uses.length > 0) {
      throw new ConflictException(
        `Not deleted, as other records use it (${uses.join(', ')}). Delete those first if you created them in this chat, else the user decides in the web interface.`,
      );
    }
    await remove(id);
    return { record, id };
  }

  /**
   * The web interface also deletes some records that others use, e.g. the owner of a car, which then has none.
   * The other records may be from the user, so an assistant must not change them this way.
   */
  private readonly records: Record<RecordType, DeletableRecord> = {
    client: {
      find: (id) =>
        this.prisma.client.findUnique({ where: { id: Number(id) } }),
      countUses: async (id) => ({
        cars: await this.prisma.car.count({ where: { clientId: Number(id) } }),
        orders: await this.prisma.order.count({
          where: { clientId: Number(id) },
        }),
      }),
      remove: (id) => this.clients.remove(Number(id)),
    },
    car: {
      find: (id) => this.prisma.car.findUnique({ where: { id: Number(id) } }),
      countUses: async (id) => ({
        orders: await this.prisma.order.count({ where: { carId: Number(id) } }),
      }),
      remove: (id) => this.cars.remove(Number(id)),
    },
    article: {
      find: (id) =>
        this.prisma.article.findUnique({ where: { id: String(id) } }),
      countUses: async (id) => ({
        'positions of orders': await this.prisma.orderPosition.count({
          where: { articleId: String(id) },
        }),
      }),
      remove: (id) => this.articles.remove(String(id)),
    },
    order: {
      find: (id) => this.prisma.order.findUnique({ where: { id: Number(id) } }),
      countUses: async (id) => ({
        'invoices and offers': await this.prisma.document.count({
          where: { orderId: Number(id) },
        }),
      }),
      remove: (id) => this.orders.remove(Number(id)),
    },
    offer: this.document(DOCUMENT_TYPE.OFFER),
    invoice: this.document(DOCUMENT_TYPE.INVOICE),
  };

  private document(type: DocumentType): DeletableRecord {
    return {
      find: (id) =>
        this.prisma.document.findFirst({ where: { id: Number(id), type } }),
      countUses: () => Promise.resolve({}),
      remove: (id) => this.documents.remove(Number(id)),
    };
  }
}

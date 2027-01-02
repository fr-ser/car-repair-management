import { ConflictException, Injectable, Type } from '@nestjs/common';
import dayjs from 'dayjs';
import { z } from 'zod';

import { CreateArticleDto, UpdateArticleDto } from '@/src/articles/article.dto';
import { ArticlesService } from '@/src/articles/articles.service';
import { CreateCarDto, UpdateCarDto } from '@/src/cars/cars.dto';
import { CarsService } from '@/src/cars/cars.service';
import { CreateClientDto, UpdateClientDto } from '@/src/clients/client.dto';
import { ClientsService } from '@/src/clients/clients.service';
import { createValidationPipe } from '@/src/common/validation-pipe';
import {
  CreateDocumentDto,
  DOCUMENT_TYPE,
  DocumentType,
} from '@/src/documents/document.dto';
import { DocumentsService } from '@/src/documents/documents.service';
import { OAuthService } from '@/src/oauth/oauth.service';
import { CreateOrderDto, UpdateOrderDto } from '@/src/orders/order.dto';
import { OrdersService } from '@/src/orders/orders.service';

import { checkPosition, mergePositions } from './mcp-order-positions';
import {
  AddWriteTool,
  StoredOrder,
  describeDocument,
  describeOrder,
  id,
} from './mcp-tools';
import {
  articleFields,
  carFields,
  clientFields,
  confirmedNew,
  documentFields,
  newOrderFields,
  orderChanges,
} from './mcp-write-schemas';

// many members of a family can share a phone number
const MAX_DUPLICATES = 5;

const PARTIAL_UPDATE =
  'Only send the fields to change: a missing field stays unchanged, null clears it.';

/** The tools for assistants whose user allowed changes */
@Injectable()
export class McpWriteTools {
  private readonly validationPipe = createValidationPipe();

  constructor(
    private oauthService: OAuthService,
    private articles: ArticlesService,
    private cars: CarsService,
    private clients: ClientsService,
    private documents: DocumentsService,
    private orders: OrdersService,
  ) {}

  addTo(addWriteTool: AddWriteTool) {
    addWriteTool(
      'create_client',
      {
        title: 'Kunde anlegen',
        description:
          'Creates a client. Needs a first name, last name or company, and an email, landline or phone number. The address is printed on invoices, so ask for it too. Read the spelling of the name back to the user.',
        inputSchema: clientFields.extend({ confirmedNew }),
        record: 'client',
        change: 'create',
      },
      async ({ confirmedNew, ...input }) => {
        const dto = await this.toDto(CreateClientDto, input);
        if (!confirmedNew) {
          refuseDuplicates(
            'There are clients with the same name, company or phone number. If the user means one of them, use it instead, and correct it with update_client if needed.',
            await this.clients.findDuplicates(dto, [
              dto.phoneNumber,
              dto.landline,
            ]),
          );
        }
        return this.clients.create(dto);
      },
    );
    addWriteTool(
      'update_client',
      {
        title: 'Kunde ändern',
        description: `Changes a client. ${PARTIAL_UPDATE}`,
        inputSchema: clientFields.partial().extend({ id: id('client') }),
        record: 'client',
        change: 'update',
      },
      async ({ id, ...changes }) =>
        this.clients.update(id, await this.toDto(UpdateClientDto, changes)),
    );
    addWriteTool(
      'create_car',
      {
        title: 'Auto anlegen',
        description: 'Creates a car, usually with the client who owns it.',
        inputSchema: carFields.extend({ confirmedNew }),
        record: 'car',
        change: 'create',
      },
      async ({ confirmedNew, ...input }) => {
        const dto = await this.toDto(CreateCarDto, input);
        if (!confirmedNew) {
          refuseDuplicates(
            'There are cars with the same license plate or VIN. If the user means one of them, use it instead. If only its owner or license plate is new, ask whether to change it with update_car.',
            await this.cars.findDuplicates(dto),
          );
        }
        return this.cars.create(dto);
      },
    );
    addWriteTool(
      'update_car',
      {
        title: 'Auto ändern',
        description: `Changes a car. ${PARTIAL_UPDATE}`,
        inputSchema: carFields.partial().extend({ id: id('car') }),
        record: 'car',
        change: 'update',
      },
      async ({ id, ...changes }) =>
        this.cars.update(id, await this.toDto(UpdateCarDto, changes)),
    );
    addWriteTool(
      'create_order',
      {
        title: 'Auftrag anlegen',
        description:
          'Creates an order for a car and a client, whose ids have to be looked up first. The stock of the articles in its positions goes down. An order can still be changed, but not deleted by you: only create it once you know the client and the car, and never a second time for the same work. Ask for the positions first; leave out missing ones, or their prices and amounts, only if the user wants to add them later.',
        inputSchema: newOrderFields,
        record: 'order',
        change: 'create',
      },
      async ({ confirmedNew, ...input }) => {
        const positions = input.positions ?? [];
        positions.forEach(checkPosition);
        const dto = await this.toDto(CreateOrderDto, {
          ...input,
          orderDate: input.orderDate ?? dayjs().format('YYYY-MM-DD'),
          positions: positions.map(withSortOrder),
        });
        if (!confirmedNew) {
          // also if an assistant repeats a call, e.g. after a timeout
          refuseDuplicates(
            'There are orders for this car on the same date. If the user means the same work, use the order instead, and change it with update_order if needed.',
            await this.orders.findOfCarOnDate(dto.carId, dto.orderDate),
          );
        }
        const order = await this.orders.create(dto);
        return this.withPartNumberCheck(order);
      },
    );
    addWriteTool(
      'update_order',
      {
        title: 'Auftrag ändern',
        description: `Changes an order. ${PARTIAL_UPDATE} To add, change, move or remove positions, read the order first and send all of its positions. The stock of the articles follows the positions. Existing invoices and offers do not change.`,
        inputSchema: orderChanges.extend({ id: id('order') }),
        record: 'order',
        change: 'update',
      },
      async ({ id, positions, removedPositionIds, ...changes }) => {
        const stored = await this.orders.findOne(id);
        const changesPositions = positions ?? removedPositionIds;
        const order = await this.orders.update(
          id,
          await this.toDto(UpdateOrderDto, {
            ...changes,
            ...(changesPositions && {
              positions: mergePositions(
                stored.positions,
                positions,
                removedPositionIds,
              ).map(withSortOrder),
            }),
          }),
        );
        return this.withPartNumberCheck(order, stored);
      },
    );
    addWriteTool(
      'create_article',
      {
        title: 'Artikel anlegen',
        description: 'Creates an article of the inventory.',
        inputSchema: articleFields.extend({
          id: z.string().describe('The article number, which cannot change'),
        }),
        record: 'article',
        change: 'create',
      },
      async (input) =>
        this.articles.create(await this.toDto(CreateArticleDto, input)),
    );
    addWriteTool(
      'update_article',
      {
        title: 'Artikel ändern',
        description: `Changes an article. ${PARTIAL_UPDATE} The amount in stock already follows the orders, so only change it to correct it.`,
        inputSchema: articleFields.partial().extend({
          id: z.string().describe('The article number'),
        }),
        record: 'article',
        change: 'update',
      },
      async ({ id, ...changes }) =>
        this.articles.update(id, await this.toDto(UpdateArticleDto, changes)),
    );
    addWriteTool(
      'create_offer',
      {
        title: 'Kostenvoranschlag erstellen',
        description:
          'Creates an offer from the current state of an order. It does not follow later changes of the order.',
        inputSchema: documentFields,
        record: 'offer',
        change: 'create',
      },
      (input) => this.createDocument(DOCUMENT_TYPE.OFFER, input),
    );
    addWriteTool(
      'create_invoice',
      {
        title: 'Rechnung erstellen',
        description:
          'Creates the invoice from the current state of an order. It is a legal document that cannot be changed afterwards and does not follow later changes of the order: show the user the client, the positions and the total first, and only create it once they confirm. The order needs at least one item, and every item a price and an amount. Fails if the order already has an invoice.',
        inputSchema: documentFields,
        record: 'invoice',
        change: 'issue',
      },
      async (input) => {
        // assistants repeat calls, e.g. after a timeout, and an order rarely needs a second invoice
        const documents = await this.documents.findByOrderId(input.orderId);
        const invoice = documents.find(
          ({ type }) => type === DOCUMENT_TYPE.INVOICE,
        );
        if (invoice) {
          throw new ConflictException(
            `The order already has the invoice ${invoice.documentNumber}. If it is wrong, ask the user to delete it in the web interface before you create it again. Only the user can create a second one.`,
          );
        }
        return this.createDocument(DOCUMENT_TYPE.INVOICE, input);
      },
    );
  }

  /**
   * Most parts are no articles, so their numbers are allowed as in the web interface. One that was never used before
   * may be misheard or made up by the assistant.
   */
  private async withPartNumberCheck(order: StoredOrder, before?: StoredOrder) {
    const described = describeOrder(order, this.oauthService.baseUrl);
    const knownIds = before?.positions.map(({ articleId }) => articleId) ?? [];
    const newIds = order.positions.flatMap(({ articleId }) =>
      articleId && !knownIds.includes(articleId) ? articleId : [],
    );
    const noArticles = await this.articles.findUnknownIds(newIds);
    const usedIds = await this.orders.findUsedArticleIds(noArticles, order.id);
    const unknownIds = noArticles.filter((id) => !usedIds.includes(id));
    if (unknownIds.length === 0) return described;
    return {
      ...described,
      warning: `Saved, but these part numbers are neither articles nor in earlier orders: ${JSON.stringify(unknownIds)}. That is normal for new parts, but read them back to the user, and correct them if they are a mistake.`,
    };
  }

  /** Like the web interface, it dates the document as the order unless told otherwise */
  private async createDocument(
    type: DocumentType,
    { orderId, documentDate }: z.output<typeof documentFields>,
  ) {
    const { orderDate } = await this.orders.findOne(orderId);
    const document = await this.documents.create(
      await this.toDto(CreateDocumentDto, {
        orderId,
        type,
        documentDate: documentDate ?? orderDate,
      }),
    );
    return describeDocument(document, this.oauthService.baseUrl);
  }

  /** The same checks as for a request to the API */
  private toDto<Dto extends object>(
    metatype: Type<Dto>,
    input: object,
  ): Promise<Dto> {
    return this.validationPipe.transform(input, {
      type: 'body',
      metatype,
    }) as Promise<Dto>;
  }
}

/** Lets the user decide: the web interface shows them a warning, but an assistant would save without asking */
function refuseDuplicates(message: string, existing: object[]) {
  if (existing.length === 0) return;
  throw new ConflictException({
    message: `Not saved, as this may be a duplicate. ${message} Else repeat the call with "confirmedNew".`,
    existing: existing.slice(0, MAX_DUPLICATES),
  });
}

/** The API needs the positions numbered */
const withSortOrder = <Position extends object>(
  position: Position,
  sortOrder: number,
) => ({ ...position, sortOrder });

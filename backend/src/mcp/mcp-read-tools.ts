import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { ArticlesService } from '@/src/articles/articles.service';
import { CarsQueryDto } from '@/src/cars/cars.dto';
import { CarsService } from '@/src/cars/cars.service';
import { ClientsService } from '@/src/clients/clients.service';
import {
  MAX_SEARCH_LENGTH,
  PaginatedResponseDto,
  SearchPaginationQueryDto,
} from '@/src/common/dto/pagination.dto';
import { documentPdfFilename } from '@/src/documents/document-pdf';
import { DOCUMENT_TYPE, DocumentsQueryDto } from '@/src/documents/document.dto';
import { DocumentsService } from '@/src/documents/documents.service';
import { PDF_LINK_LIFETIME_S } from '@/src/oauth/oauth.constants';
import { OAuthService } from '@/src/oauth/oauth.service';
import {
  NotInvoicedOrdersQueryDto,
  OrdersListQueryDto,
} from '@/src/orders/order.dto';
import { CarsAndClients, OrdersService } from '@/src/orders/orders.service';

import { MAX_ARTICLES_LIMIT } from './mcp-instructions';
import { AddTool, describeDocument, describeOrder, id } from './mcp-tools';

// an order with its positions is large, and assistants limit the size of an answer
const MAX_LIMIT = 25;
const MAX_SIMILAR = 5;
// the parts of a large invoice
const MAX_SEARCHES = 20;

const SIMILAR =
  'Records that are only spelled alike or sound alike are listed separately as "similar".';
const SIMILAR_OWNERS =
  'License plates are also found with other spaces or hyphens. If nothing is found, those of cars and clients that are only spelled alike or sound alike are listed separately as "similar".';
const pagination = {
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(MAX_LIMIT).default(10),
};
const search = (fields: string) =>
  z
    .string()
    .trim()
    .max(MAX_SEARCH_LENGTH)
    .optional()
    .describe(`Text contained in ${fields}, ignoring case`);

/** The tools for every connected assistant: they must not change anything */
@Injectable()
export class McpReadTools {
  constructor(
    private oauthService: OAuthService,
    private articles: ArticlesService,
    private cars: CarsService,
    private clients: ClientsService,
    private documents: DocumentsService,
    private orders: OrdersService,
  ) {}

  addTo(addTool: AddTool) {
    addTool(
      'search_clients',
      {
        title: 'Kunden suchen',
        description: `Lists clients, the newest first. ${SIMILAR}`,
        inputSchema: z.strictObject({
          search: search('the client number, name or company'),
          ...pagination,
        }),
      },
      async (input) =>
        withSimilar(
          input,
          await this.clients.findAll(toQuery(SearchPaginationQueryDto, input)),
          (search, foundIds) =>
            this.clients.findSimilar(search, foundIds, MAX_SIMILAR),
        ),
    );
    addTool(
      'get_client',
      {
        title: 'Kunde anzeigen',
        description: 'Returns all details of one client with their cars.',
        inputSchema: z.strictObject({ id: id('client') }),
      },
      (input) => this.clients.findOne(input.id),
    );
    addTool(
      'search_cars',
      {
        title: 'Autos suchen',
        description: `Lists cars with their owner, the newest first. ${SIMILAR} They are also searched by make and model, e.g. "Golf Müller", and by license plates with other spaces or hyphens.`,
        inputSchema: z.strictObject({
          search: search(
            'the car number, license plate or the name or company of the owner',
          ),
          clientId: id('client').optional(),
          ...pagination,
        }),
      },
      async (input) =>
        withSimilar(
          input,
          await this.cars.findAll(toQuery(CarsQueryDto, input)),
          (search, foundIds) =>
            this.cars.findSimilar(
              search,
              foundIds,
              MAX_SIMILAR,
              input.clientId,
            ),
        ),
    );
    addTool(
      'get_car',
      {
        title: 'Auto anzeigen',
        description: 'Returns all details of one car with its owner.',
        inputSchema: z.strictObject({ id: id('car') }),
      },
      (input) => this.cars.findOne(input.id),
    );
    addTool(
      'search_orders',
      {
        title: 'Aufträge suchen',
        description: `Lists orders with their positions, car and client, the newest first. To find all orders of a client or car, look up its id first and filter by it, as several can have the same name. ${SIMILAR_OWNERS}`,
        inputSchema: z.strictObject({
          search: search(
            'the order number, title, license plate or name or company of the client',
          ),
          clientId: id('client').optional(),
          carId: id('car').optional(),
          ...pagination,
        }),
      },
      (input) =>
        this.withSimilarOwners(input, (input, of) =>
          this.orders.findAll(toQuery(OrdersListQueryDto, input), of),
        ),
    );
    addTool(
      'report_orders_without_invoice',
      {
        title: 'Aufträge ohne Rechnung',
        description: `Report of the orders without an invoice, except cancelled ones, by order date with the latest first. ${SIMILAR_OWNERS}`,
        inputSchema: z.strictObject({
          search: search(
            'the order number, title, license plate or name of the client',
          ),
          withoutOffer: z
            .boolean()
            .default(false)
            .describe('Also leave out the orders with an offer'),
          ...pagination,
        }),
      },
      (input) =>
        this.withSimilarOwners(input, (input, of) =>
          this.orders.findNotInvoicedOverview(
            toQuery(NotInvoicedOrdersQueryDto, input),
            of,
          ),
        ),
    );
    addTool(
      'get_order',
      {
        title: 'Auftrag anzeigen',
        description:
          'Returns one order with its positions and total amounts, and the invoices and offers created from it.',
        inputSchema: z.strictObject({ id: id('order') }),
      },
      async (input) => {
        const [order, documents] = await Promise.all([
          this.orders.findOne(input.id),
          this.documents.findByOrderId(input.id),
        ]);
        return {
          ...describeOrder(order, this.oauthService.baseUrl),
          documents,
        };
      },
    );
    addTool(
      'search_documents',
      {
        title: 'Rechnungen und Angebote suchen',
        description: `Lists invoices and offers without their positions, the newest first. To find those of a client, look up their orders first. ${SIMILAR_OWNERS}`,
        inputSchema: z.strictObject({
          search: search(
            'the document number, the license plate of the car, or the name or company of the client',
          ),
          type: z.enum(DOCUMENT_TYPE).optional(),
          orderId: id('order').optional(),
          ...pagination,
        }),
      },
      (input) =>
        this.withSimilarOwners(input, (input, of) =>
          this.documents.findAll(toQuery(DocumentsQueryDto, input), of),
        ),
    );
    addTool(
      'get_document',
      {
        title: 'Rechnung oder Angebot anzeigen',
        description:
          'Returns one invoice or offer with its positions and total amounts.',
        inputSchema: z.strictObject({ id: id('document') }),
      },
      async (input) => {
        const document = await this.documents.findOne(input.id);
        return describeDocument(document, this.oauthService.baseUrl);
      },
    );
    addTool(
      'get_document_pdf',
      {
        title: 'Rechnung oder Angebot als PDF herunterladen',
        description: `Returns a link that downloads one invoice or offer as the PDF file that the client receives; an invoice contains its e-invoice (ZUGFeRD). Give the link to the user as it is. It works for ${PDF_LINK_LIFETIME_S / 60} minutes and without a login, so it is only for the user, not for the client: the user sends the file itself. If it has expired, call the tool again.`,
        inputSchema: z.strictObject({ id: id('document') }),
      },
      // A link, as assistants limit the size of an answer and most cannot turn encoded text into a file for the user.
      // It also spares the server to render a PDF that nobody opens.
      async (input, connection) => {
        const document = await this.documents.findOne(input.id);
        return {
          filename: documentPdfFilename(document),
          downloadUrl: await this.oauthService.getPdfUrl(connection, input.id),
          validMinutes: PDF_LINK_LIFETIME_S / 60,
        };
      },
    );
    addTool(
      'search_articles',
      {
        title: 'Artikel suchen',
        description: `Lists articles with their price and the amount in stock, the newest first: the labor and services of the shop and the parts in stock. The list is short, so read it as a whole without a search text and with the limit ${MAX_ARTICLES_LIMIT} to find what the user means. Most parts are bought for one order and are no articles: find them with search_earlier_positions. ${SIMILAR}`,
        inputSchema: z.strictObject({
          search: search('the article number or description'),
          ...pagination,
          limit: z.number().int().min(1).max(MAX_ARTICLES_LIMIT).default(10),
        }),
      },
      async (input) =>
        withSimilar(
          input,
          await this.articles.findAll(toQuery(SearchPaginationQueryDto, input)),
          (search, foundIds) =>
            this.articles.findSimilar(search, foundIds, MAX_SIMILAR),
        ),
    );
    addTool(
      'search_earlier_positions',
      {
        title: 'Frühere Positionen suchen',
        description:
          'Finds how parts and work were described and charged for in earlier orders, with the part number ("articleId"), price, amount and discount of the latest order that had them and the car of that order. Use it for the positions of a new order, with all searches in one call. The part number belongs to the car that it was used for: only take it over if the user confirms that it is the same part. An "articlePrice" is the current price in the inventory; null means that it is no article.',
        inputSchema: z.strictObject({
          searches: z
            .array(z.string().trim().min(1).max(MAX_SEARCH_LENGTH))
            .min(1)
            .max(MAX_SEARCHES)
            .describe(
              'One text for each position: the German term, optionally with the make of the car or the part number, e.g. ["Ölfilter BMW", "Bremsbelagsatz VA"]. Spelling mistakes do not matter.',
            ),
          clientId: id('client')
            .optional()
            .describe('Only in the orders of this client'),
          carId: id('car')
            .optional()
            .describe('Only in the orders of this car'),
          limit: z
            .number()
            .int()
            .min(1)
            .max(10)
            .default(5)
            .describe('The most results for each search'),
        }),
      },
      ({ searches, ...options }) =>
        this.orders.findEarlierPositions(searches, options),
    );
  }

  /**
   * If nothing is found, adds the records of the cars and clients that are like the search text: without them, a
   * misheard license plate or name looks as if there was no order.
   */
  private async withSimilarOwners<
    Input extends { search?: string; limit: number },
    Item,
  >(
    input: Input,
    findAll: (
      input: Input,
      of?: CarsAndClients,
    ) => Promise<PaginatedResponseDto<Item>>,
  ) {
    const { search } = input;
    const found = await findAll(input);
    if (!search || found.meta.totalItems > 0) return found;
    const [cars, clients] = await Promise.all([
      this.cars.findSimilar(search, [], MAX_SIMILAR),
      this.clients.findSimilar(search, [], MAX_SIMILAR),
    ]);
    if (cars.length === 0 && clients.length === 0) return found;
    const similar = await findAll(
      { ...input, search: undefined, page: 1, limit: MAX_SIMILAR },
      {
        carIds: cars.map(({ id }) => id),
        clientIds: clients.map(({ id }) => id),
      },
    );
    return similar.data.length > 0
      ? { ...found, similar: similar.data }
      : found;
  }
}

/**
 * Adds the records that are only like the search text, as dictated names are often misspelled. They are also needed if
 * some were found, e.g. "Schmitt" beside "Schmidt".
 */
async function withSimilar<Item extends { id: number | string }, Similar>(
  { search, page }: { search?: string; page: number },
  found: PaginatedResponseDto<Item>,
  findSimilar: (search: string, foundIds: Item['id'][]) => Promise<Similar[]>,
) {
  if (!search || page > 1 || found.meta.hasNextPage) return found;
  const similar = await findSimilar(
    search,
    found.data.map(({ id }) => id),
  );
  return similar.length > 0 ? { ...found, similar } : found;
}

/** The services expect an instance, whose getters they use; zod has checked the values already */
function toQuery<Query extends object>(
  Dto: new () => Query,
  input: Partial<Query>,
): Query {
  return Object.assign(new Dto(), input);
}

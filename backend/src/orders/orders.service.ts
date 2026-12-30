import { Injectable, NotFoundException } from '@nestjs/common';

import { Prisma } from '@/src/generated/prisma/client';

import { clientNameMatches } from '@/src/clients/client-name-search';
import { PaginatedResponseDto } from '@/src/common/dto/pagination.dto';
import { findSimilar, foldText } from '@/src/common/similar-text';
import { caseVariants, containsText } from '@/src/common/text-search';
import { DOCUMENT_TYPE } from '@/src/documents/document.dto';
import { PrismaService } from '@/src/prisma/prisma.service';

import {
  CreateOrderDto,
  NotInvoicedOrdersQueryDto,
  OrderStatus,
  OrdersListQueryDto,
  PositionType,
  UpdateOrderDto,
} from './order.dto';

const overviewInclude = {
  car: { select: { carNumber: true, licensePlate: true } },
  client: {
    select: {
      clientNumber: true,
      firstName: true,
      lastName: true,
      company: true,
    },
  },
};

const orderInclude = {
  positions: { orderBy: { sortOrder: 'asc' as const } },
  ...overviewInclude,
};

// The columns the overview report searches in, in raw SQL
const overviewSearchColumns = [
  'o."orderNumber"',
  'o."title"',
  'car."licensePlate"',
  'car."carNumber"',
  'client."firstName"',
  'client."lastName"',
  'client."company"',
  'client."clientNumber"',
];

type EarlierPositionRow = {
  articleId: string | null;
  description: string;
  pricePerUnit: Prisma.Decimal | number | null;
  amount: Prisma.Decimal | number | null;
  discount: Prisma.Decimal | number | null;
  articlePrice: Prisma.Decimal | number | null;
  orderDate: string;
  manufacturer: string;
  model: string;
  timesUsed: number | bigint;
};

// never in exponential notation
const toDecimalString = (value: Prisma.Decimal | number | null) =>
  value === null ? null : new Prisma.Decimal(value).toFixed();

@Injectable()
export class OrdersService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateOrderDto) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          title: dto.title,
          description: dto.description,
          orderDate: dto.orderDate,
          kmStand: dto.kmStand,
          status: dto.status ?? OrderStatus.IN_PROGRESS,
          paymentMethod: dto.paymentMethod,
          paymentDueDate: dto.paymentDueDate,
          orderNumber: '',
          carId: dto.carId,
          clientId: dto.clientId,
          positions: {
            create: dto.positions ?? [],
          },
        },
        include: orderInclude,
      });

      const updated = await tx.order.update({
        where: { id: order.id },
        data: { orderNumber: `Auf${order.id}` },
        include: orderInclude,
      });

      await this._adjustInventory(tx, [], updated.positions);

      return updated;
    });
  }

  // Orders without an invoice (and optionally without an offer). The users do
  // not maintain the status, so only cancelled orders, an explicit choice, are
  // left out. Documents keep only the order id, without a relation Prisma could
  // filter on, so the filter is raw SQL.
  async findNotInvoicedOverview(query: NotInvoicedOrdersQueryDto) {
    const { page, limit, search, withoutOffer } = query;

    const excludedTypes: string[] = [DOCUMENT_TYPE.INVOICE];
    if (withoutOffer) excludedTypes.push(DOCUMENT_TYPE.OFFER);
    const conditions = [
      Prisma.sql`o."status" <> ${OrderStatus.CANCELLED}`,
      Prisma.sql`NOT EXISTS (
        SELECT 1 FROM "Document" d
        WHERE d."type" IN (${Prisma.join(excludedTypes)}) AND d."orderId" = o."id"
      )`,
    ];
    if (search) {
      const patterns = caseVariants(search).map(
        (text) => `%${text.replace(/[\\%_]/g, '\\$&')}%`,
      );
      const matches = overviewSearchColumns.flatMap((column) =>
        patterns.map(
          (pattern) =>
            Prisma.sql`${Prisma.raw(column)} LIKE ${pattern} ESCAPE '\\'`,
        ),
      );
      conditions.push(Prisma.sql`(${Prisma.join(matches, ' OR ')})`);
    }
    const from = Prisma.sql`
      FROM "Order" o
      JOIN "Car" car ON car."id" = o."carId"
      JOIN "Client" client ON client."id" = o."clientId"
      WHERE ${Prisma.join(conditions, ' AND ')}`;

    const [countRows, idRows] = await Promise.all([
      this.prisma.$queryRaw<{ total: number | bigint }[]>`
        SELECT COUNT(*) AS total ${from}`,
      this.prisma.$queryRaw<{ id: number }[]>`
        SELECT o."id" ${from}
        ORDER BY o."orderDate" DESC, o."id" DESC
        LIMIT ${limit} OFFSET ${query.skip}`,
    ]);

    const data = await this.prisma.order.findMany({
      where: { id: { in: idRows.map(({ id }) => id) } },
      orderBy: [{ orderDate: 'desc' }, { id: 'desc' }],
      include: overviewInclude,
    });

    return new PaginatedResponseDto(data, Number(countRows[0].total), {
      page,
      limit,
    });
  }

  /**
   * What the shop charged for before, for each search text: most parts are bought for one order and are no articles, so
   * their descriptions, part numbers and prices are only in the orders.
   * Positions with the same description and part number are one result with the values of the latest order.
   */
  async findEarlierPositions(
    searches: string[],
    {
      limit,
      clientId,
      carId,
    }: { limit: number; clientId?: number; carId?: number },
  ) {
    const conditions = [
      Prisma.sql`p."type" = ${PositionType.ITEM}`,
      Prisma.sql`TRIM(COALESCE(p."description", '')) <> ''`,
      Prisma.sql`o."status" <> ${OrderStatus.CANCELLED}`,
    ];
    if (clientId) conditions.push(Prisma.sql`o."clientId" = ${clientId}`);
    if (carId) conditions.push(Prisma.sql`o."carId" = ${carId}`);

    const rows = await this.prisma.$queryRaw<EarlierPositionRow[]>`
      WITH used AS (
        SELECT
          NULLIF(TRIM(p."articleId"), '') AS "articleId",
          TRIM(p."description") AS "description",
          p."pricePerUnit", p."amount", p."discount", p."id",
          o."orderDate", o."carId"
        FROM "OrderPosition" p
        JOIN "Order" o ON o."id" = p."orderId"
        WHERE ${Prisma.join(conditions, ' AND ')}
      ), ranked AS (
        SELECT *,
          COUNT(*) OVER (PARTITION BY "articleId", "description") AS "timesUsed",
          ROW_NUMBER() OVER (
            PARTITION BY "articleId", "description"
            ORDER BY "orderDate" DESC, "id" DESC
          ) AS "position"
        FROM used
      )
      SELECT r."articleId", r."description", r."pricePerUnit", r."amount",
        r."discount", r."orderDate", r."timesUsed",
        a."price" AS "articlePrice", car."manufacturer", car."model"
      FROM ranked r
      JOIN "Car" car ON car."id" = r."carId"
      LEFT JOIN "Article" a ON a."id" = r."articleId"
      WHERE r."position" = 1
      ORDER BY r."orderDate" DESC, r."id" DESC`;

    const positions = rows.map((row) => ({
      item: {
        articleId: row.articleId,
        description: row.description,
        pricePerUnit: toDecimalString(row.pricePerUnit),
        amount: toDecimalString(row.amount),
        discount: toDecimalString(row.discount),
        orderDate: row.orderDate,
        car: `${row.manufacturer} ${row.model}`,
        timesUsed: Number(row.timesUsed),
        /** null if it is no article */
        articlePrice: toDecimalString(row.articlePrice),
      },
      text: foldText(
        [row.description, row.articleId, row.manufacturer, row.model].join(' '),
      ),
    }));
    return searches.map((search) => ({
      search,
      positions: findSimilar(search, positions, { limit }),
    }));
  }

  /** Those of the ids that positions of other orders have */
  async findUsedArticleIds(
    ids: string[],
    exceptOrderId: number,
  ): Promise<string[]> {
    const positions = await this.prisma.orderPosition.findMany({
      where: { articleId: { in: ids }, orderId: { not: exceptOrderId } },
      select: { articleId: true },
      distinct: ['articleId'],
    });
    return positions.flatMap(({ articleId }) => articleId ?? []);
  }

  async findAll(query: OrdersListQueryDto) {
    const { page, limit, search, clientId, carId } = query;

    const where: Prisma.OrderWhereInput = {};
    if (clientId) where.clientId = clientId;
    if (carId) where.carId = carId;
    if (search) {
      where.OR = [
        ...containsText(['orderNumber', 'title'], search),
        { car: { OR: containsText(['licensePlate'], search) } },
        { client: clientNameMatches(search) },
      ];
    }

    const [total, data] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: query.skip,
        take: limit,
        include: orderInclude,
      }),
    ]);

    return new PaginatedResponseDto(data, total, { page, limit });
  }

  async findOne(id: number) {
    return this.prisma.order.findUniqueOrThrow({
      where: { id },
      include: orderInclude,
    });
  }

  async update(id: number, dto: UpdateOrderDto) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.order.findUniqueOrThrow({
        where: { id },
        include: { positions: true },
      });

      if (dto.positions !== undefined) {
        await tx.orderPosition.deleteMany({ where: { orderId: id } });
      }

      const updated = await tx.order.update({
        where: { id },
        data: {
          title: dto.title,
          description: dto.description,
          orderDate: dto.orderDate,
          kmStand: dto.kmStand,
          status: dto.status,
          paymentMethod: dto.paymentMethod,
          paymentDueDate: dto.paymentDueDate,
          carId: dto.carId,
          clientId: dto.clientId,
          ...(dto.positions !== undefined && {
            positions: { create: dto.positions },
          }),
          // Prisma does not set it when only the positions change
          updatedAt: new Date(),
        },
        include: orderInclude,
      });

      if (dto.positions !== undefined) {
        await this._adjustInventory(tx, existing.positions, updated.positions);
      }

      return updated;
    });
  }

  async remove(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id },
        include: { positions: true },
      });

      if (!order) throw new NotFoundException(`Order ${id} not found`);

      await this._adjustInventory(tx, order.positions, []);

      return tx.order.delete({ where: { id } });
    });
  }

  private async _adjustInventory(
    tx: Prisma.TransactionClient,
    oldPositions: Array<{
      type: string;
      articleId: string | null;
      amount: Prisma.Decimal | null;
    }>,
    newPositions: Array<{
      type: string;
      articleId: string | null;
      amount: Prisma.Decimal | null;
    }>,
  ) {
    const delta = new Map<string, Prisma.Decimal>();

    for (const pos of oldPositions) {
      if (pos.type === 'item' && pos.articleId && pos.amount != null) {
        const prev = delta.get(pos.articleId) ?? new Prisma.Decimal(0);
        delta.set(pos.articleId, prev.plus(pos.amount));
      }
    }

    for (const pos of newPositions) {
      if (pos.type === 'item' && pos.articleId && pos.amount != null) {
        const prev = delta.get(pos.articleId) ?? new Prisma.Decimal(0);
        delta.set(pos.articleId, prev.minus(pos.amount));
      }
    }

    for (const [articleId, change] of delta.entries()) {
      if (!change.isZero()) {
        await tx.article.updateMany({
          where: { id: articleId, amount: { not: null } },
          data: { amount: { increment: change } },
        });
      }
    }
  }
}

import { Injectable } from '@nestjs/common';

import { LastPageLoad } from '@/src/generated/prisma/client';

import { PrismaService } from '@/src/prisma/prisma.service';

/** The major tables, by their name in the database, so the SQL tab of the debug page can query them */
export const OVERVIEW_TABLES = [
  'Client',
  'Car',
  'Article',
  'Order',
  'Document',
] as const;

export type TableOverview = {
  table: (typeof OVERVIEW_TABLES)[number];
  count: number;
  /** When the newest row was created, or null if there is none */
  lastCreatedAt: Date | null;
};

@Injectable()
export class DatabaseOverviewService {
  constructor(private prisma: PrismaService) {}

  async getOverview(): Promise<TableOverview[]> {
    const query = { _count: true, _max: { createdAt: true } } as const;
    const [Client, Car, Article, Order, Document] = await Promise.all([
      this.prisma.client.aggregate(query),
      this.prisma.car.aggregate(query),
      this.prisma.article.aggregate(query),
      this.prisma.order.aggregate(query),
      this.prisma.document.aggregate(query),
    ]);
    const results = { Client, Car, Article, Order, Document };
    return OVERVIEW_TABLES.map((table) => ({
      table,
      count: results[table]._count,
      lastCreatedAt: results[table]._max.createdAt,
    }));
  }

  /** The latest page load of each user, the most recent first */
  getLastPageLoads(): Promise<LastPageLoad[]> {
    return this.prisma.lastPageLoad.findMany({
      orderBy: { updatedAt: 'desc' },
    });
  }
}

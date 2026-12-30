import { Injectable } from '@nestjs/common';

import { LastPageLoad, OAuthGrant } from '@/src/generated/prisma/client';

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
  /** When a row was last created or changed, or null if there is none */
  lastUpdatedAt: Date | null;
};

export type UserActivity = LastPageLoad & {
  /** The latest use of an AI assistant that the user connected, or null without a connected one */
  lastAssistantUse: Pick<OAuthGrant, 'clientName' | 'lastUsedAt'> | null;
};

@Injectable()
export class DatabaseOverviewService {
  constructor(private prisma: PrismaService) {}

  async getOverview(): Promise<TableOverview[]> {
    const query = { _count: true, _max: { updatedAt: true } } as const;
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
      lastUpdatedAt: results[table]._max.updatedAt,
    }));
  }

  /** The latest page load of each user, the most recent first, with the latest use of their AI assistants */
  async getLastPageLoads(): Promise<UserActivity[]> {
    const [pageLoads, grants] = await Promise.all([
      this.prisma.lastPageLoad.findMany({ orderBy: { updatedAt: 'desc' } }),
      this.prisma.oAuthGrant.findMany({
        select: { userName: true, clientName: true, lastUsedAt: true },
        orderBy: { lastUsedAt: 'asc' },
      }),
    ]);
    // a user can connect several assistants: the last used one replaces the others
    const lastUses = new Map(
      grants.map(({ userName, clientName, lastUsedAt }) => [
        userName,
        { clientName, lastUsedAt },
      ]),
    );
    return pageLoads.map((pageLoad) => ({
      ...pageLoad,
      lastAssistantUse: lastUses.get(pageLoad.userName) ?? null,
    }));
  }
}

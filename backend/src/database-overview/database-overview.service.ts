import { Injectable } from '@nestjs/common';

import { PrismaService } from '@/src/prisma/prisma.service';

export const OVERVIEW_ENTITIES = [
  'clients',
  'cars',
  'orders',
  'documents',
  'articles',
] as const;

export type EntityOverview = {
  entity: (typeof OVERVIEW_ENTITIES)[number];
  count: number;
  /** When the newest row was created, or null if there is none */
  lastCreatedAt: Date | null;
};

@Injectable()
export class DatabaseOverviewService {
  constructor(private prisma: PrismaService) {}

  async getOverview(): Promise<EntityOverview[]> {
    const query = { _count: true, _max: { createdAt: true } } as const;
    const [clients, cars, orders, documents, articles] = await Promise.all([
      this.prisma.client.aggregate(query),
      this.prisma.car.aggregate(query),
      this.prisma.order.aggregate(query),
      this.prisma.document.aggregate(query),
      this.prisma.article.aggregate(query),
    ]);
    const results = { clients, cars, orders, documents, articles };
    return OVERVIEW_ENTITIES.map((entity) => ({
      entity,
      count: results[entity]._count,
      lastCreatedAt: results[entity]._max.createdAt,
    }));
  }
}

import { Injectable } from '@nestjs/common';

import { Article } from '@/src/generated/prisma/client';

import {
  PaginatedResponseDto,
  SearchPaginationQueryDto,
} from '@/src/common/dto/pagination.dto';
import {
  findSimilar,
  foldText,
  minScoreBeside,
} from '@/src/common/similar-text';
import { containsText } from '@/src/common/text-search';
import { PrismaService } from '@/src/prisma/prisma.service';

import { CreateArticleDto, UpdateArticleDto } from './article.dto';

@Injectable()
export class ArticlesService {
  constructor(private prisma: PrismaService) {}

  create(createArticleDto: CreateArticleDto) {
    return this.prisma.article.create({
      data: createArticleDto,
    });
  }

  async findAll(query: SearchPaginationQueryDto) {
    const { page, limit, search } = query;

    const where = search
      ? {
          OR: containsText(['id', 'description'], search),
        }
      : {};

    const [total, data] = await Promise.all([
      this.prisma.article.count({ where }),
      this.prisma.article.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: query.skip,
        take: limit,
      }),
    ]);

    return new PaginatedResponseDto<Article>(data, total, { page, limit });
  }

  /** Articles whose description is like the search text, without those that are found already */
  async findSimilar(search: string, foundIds: string[], limit: number) {
    const articles = await this.prisma.article.findMany({
      where: { id: { notIn: foundIds } },
      orderBy: { createdAt: 'desc' },
    });
    return findSimilar(
      search,
      articles.map((article) => ({
        item: article,
        text: foldText(`${article.id} ${article.description}`),
      })),
      { limit, minScore: minScoreBeside(foundIds.length) },
    );
  }

  /** Those of the ids that no article has */
  async findUnknownIds(ids: string[]): Promise<string[]> {
    const articles = await this.prisma.article.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    });
    const knownIds = new Set(articles.map(({ id }) => id));
    return [...new Set(ids)].filter((id) => !knownIds.has(id));
  }

  update(id: string, updateArticleDto: UpdateArticleDto) {
    return this.prisma.article.update({
      where: { id },
      data: updateArticleDto,
    });
  }

  remove(id: string) {
    return this.prisma.article.delete({ where: { id } });
  }
}

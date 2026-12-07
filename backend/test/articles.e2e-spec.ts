import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as pactum from 'pactum';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

import { CreateArticleDto, UpdateArticleDto } from '@/src/articles/article.dto';
import { AUTH_JWT_COOKIE_KEY } from '@/src/config';
import { PrismaService } from '@/src/prisma/prisma.service';

import { createTestClientApp, getValidJwt, resetDatabase } from './helpers';

describe('Articles e2e', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    [, app] = await createTestClientApp();

    prisma = app.get(PrismaService);
    const config = app.get(ConfigService);
    pactum.request.setBaseUrl(`http://localhost:${config.get('PORT')}`);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('can create articles', async () => {
    const article: CreateArticleDto = {
      id: 'foo',
      description: 'bar',
      price: '1.4',
    };

    await pactum
      .spec()
      .post('/api/articles')
      .withCookies(AUTH_JWT_COOKIE_KEY, await getValidJwt(app))
      .withBody(article)
      .expectStatus(201)
      .expectJsonLike(article);
  });

  it('can get articles', async () => {
    const articleDtos: CreateArticleDto[] = [
      { id: 'foo1', description: 'bar1', price: '1.4' },
      { id: 'foo2', description: 'bar2', price: '2.4' },
    ];
    await prisma.article.createMany({
      data: articleDtos,
    });

    await pactum
      .spec()
      .get('/api/articles')
      .withCookies(AUTH_JWT_COOKIE_KEY, await getValidJwt(app))
      .withQueryParams({ page: 1, limit: 10 })
      .expectStatus(200)
      .expectJsonLike({
        data: articleDtos,
        meta: { totalItems: articleDtos.length },
      });
  });

  it('can edit an article', async () => {
    const previousArticle: CreateArticleDto = {
      id: 'foo1',
      description: 'bar1',
      price: '1.4',
    };

    await prisma.article.create({ data: previousArticle });

    const newFields: UpdateArticleDto = {
      description: 'baz',
      price: '2.4',
    };

    await pactum
      .spec()
      .patch(`/api/articles/${previousArticle.id}`)
      .withCookies(AUTH_JWT_COOKIE_KEY, await getValidJwt(app))
      .withBody(newFields)
      .expectStatus(200)
      .expectJsonLike({ ...previousArticle, ...newFields });
  });

  it('cannot change the id of an article', async () => {
    await prisma.article.create({
      data: { id: 'A/1', description: 'Oil', price: '10' },
    });

    await pactum
      .spec()
      .patch(`/api/articles/${encodeURIComponent('A/1')}`)
      .withCookies(AUTH_JWT_COOKIE_KEY, await getValidJwt(app))
      .withBody({ id: 'A/2' })
      .expectStatus(400);
  });

  it('clears the amount set to null', async () => {
    await prisma.article.create({
      data: { id: 'A/1', description: 'Oil', price: '10', amount: '5' },
    });

    await pactum
      .spec()
      .patch(`/api/articles/${encodeURIComponent('A/1')}`)
      .withCookies(AUTH_JWT_COOKIE_KEY, await getValidJwt(app))
      .withBody({ amount: null })
      .expectStatus(200)
      .expectJsonLike({ id: 'A/1', amount: null });
  });
});

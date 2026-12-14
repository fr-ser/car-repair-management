import { describe, it } from 'vitest';

import { CreateArticleDto } from '@/src/articles/article.dto';

import { setupTestApp } from './helpers';

describe('Articles e2e', () => {
  const app = setupTestApp();

  it('can create articles', async () => {
    const article: CreateArticleDto = {
      id: 'foo',
      description: 'bar',
      price: '1.4',
    };

    await app
      .asAdmin()
      .post('/api/articles')
      .withBody(article)
      .expectStatus(201)
      .expectJsonLike(article);
  });

  it('can get articles', async () => {
    const articles: CreateArticleDto[] = [
      { id: 'foo1', description: 'bar1', price: '1.4' },
      { id: 'foo2', description: 'bar2', price: '2.4' },
    ];
    await app.prisma.article.createMany({ data: articles });

    await app
      .asAdmin()
      .get('/api/articles')
      .withQueryParams({ page: 1, limit: 10 })
      .expectStatus(200)
      .expectJsonLike({ data: articles, meta: { totalItems: 2 } });
  });

  it('can edit an article', async () => {
    await app.prisma.article.create({
      data: { id: 'foo1', description: 'bar1', price: '1.4' },
    });

    await app
      .asAdmin()
      .patch('/api/articles/foo1')
      .withBody({ description: 'baz', price: '2.4' })
      .expectStatus(200)
      .expectJsonLike({ id: 'foo1', description: 'baz', price: '2.4' });
  });

  it('cannot change the id of an article', async () => {
    await app.prisma.article.create({
      data: { id: 'A/1', description: 'Oil', price: '10' },
    });

    await app
      .asAdmin()
      .patch(`/api/articles/${encodeURIComponent('A/1')}`)
      .withBody({ id: 'A/2' })
      .expectStatus(400);
  });

  it('clears the amount set to null', async () => {
    await app.prisma.article.create({
      data: { id: 'A/1', description: 'Oil', price: '10', amount: '5' },
    });

    await app
      .asAdmin()
      .patch(`/api/articles/${encodeURIComponent('A/1')}`)
      .withBody({ amount: null })
      .expectStatus(200)
      .expectJsonLike({ id: 'A/1', amount: null });
  });
});

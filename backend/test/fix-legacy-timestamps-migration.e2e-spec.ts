import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { MigrationTestDatabase } from './migration-helpers';

const MIGRATION = '20261216120000_fix_legacy_timestamps';

describe(`migration ${MIGRATION}`, () => {
  let testDatabase: MigrationTestDatabase;
  let database: DatabaseSync;

  beforeEach(() => {
    // the schema as it was before this migration
    testDatabase = new MigrationTestDatabase(MIGRATION);
    database = testDatabase.database;
    database.exec(`
      INSERT INTO "Client" (id, updatedAt) VALUES (1, '2026-04-11T14:42:27.240+00:00');
      INSERT INTO "Car" (id, licensePlate, model, manufacturer, clientId, updatedAt)
        VALUES (1, 'B-AB 123', 'Golf', 'VW', 1, '2026-04-11T14:42:27.320+00:00');
    `);
  });

  afterEach(() => {
    testDatabase.remove();
  });

  function applyMigration() {
    testDatabase.applyMigrations();
    database = testDatabase.database;
  }

  function insertArticle(id: string, createdAt: string) {
    database
      .prepare(
        `INSERT INTO "Article" (id, price, description, createdAt, updatedAt)
         VALUES (?, 1, 'Article', ?, '2026-04-11T14:42:27.187+00:00')`,
      )
      .run(id, createdAt);
  }

  function insertOrder(
    id: number,
    orderNumber: string,
    orderDate: string,
    articleIds: string[] = [],
  ) {
    database
      .prepare(
        `INSERT INTO "Order" (id, orderNumber, title, orderDate, status, paymentDueDate, carId, clientId, createdAt, updatedAt)
         VALUES (?, ?, 'Service', ?, 'done', NULL, 1, 1, ?, '2026-04-11T14:42:27.459+00:00')`,
      )
      .run(id, orderNumber, orderDate, `${orderDate}T00:01:00.000+00:00`);
    for (const [index, articleId] of articleIds.entries()) {
      database
        .prepare(
          `INSERT INTO "OrderPosition" (orderId, type, sortOrder, articleId, updatedAt)
           VALUES (?, 'item', ?, ?, '2026-04-11T14:42:27.895+00:00')`,
        )
        .run(id, index, articleId);
    }
  }

  function insertDocument(
    id: number,
    documentNumber: string,
    documentDate: string,
    createdAt: string,
    articleIds: string[] = [],
  ) {
    database
      .prepare(
        `INSERT INTO "Document" (id, documentNumber, type, documentDate, orderId, carLicensePlate, carManufacturer, carModel, createdAt, updatedAt)
         VALUES (?, ?, 'invoice', ?, 1, 'B-AB 123', 'VW', 'Golf', ?, '2026-04-11T17:33:44.244+00:00')`,
      )
      .run(id, documentNumber, documentDate, createdAt);
    for (const [index, articleId] of articleIds.entries()) {
      database
        .prepare(
          `INSERT INTO "DocumentPosition" (documentId, type, sortOrder, articleId, updatedAt)
           VALUES (?, 'item', ?, ?, '2026-04-11T14:42:28.645+00:00')`,
        )
        .run(id, index, articleId);
    }
  }

  function getArticles() {
    return database
      .prepare('SELECT id, createdAt FROM "Article" ORDER BY id')
      .all();
  }

  it('dates imported articles by their first use in an order or document', () => {
    insertArticle('1010a', '2020-01-01T16:50:00.000+00:00');
    insertArticle('1010b', '2020-01-01T16:50:00.000+00:00');
    insertArticle('30005385', '2077-01-18T01:45:00.000+00:00');
    insertArticle('2383875', '2024-07-13T11:15:00.000+00:00');
    insertArticle('15450', '2020-01-11T17:30:00.000+00:00');
    insertArticle('3263', '2020-01-03T06:23:00.000+00:00');
    insertOrder(1, 'Auf10', '2019-03-30', ['1010b', '1010a', '2383875']);
    insertOrder(2, 'Auf20', '2026-02-28', ['30005385', '1010a']);
    insertOrder(3, 'Auf30', '2023-06-09', ['2383875']);
    // an invalid date is no first use
    insertOrder(4, 'Auf40', '03.07.2019', ['3263']);
    insertOrder(5, 'Auf50', '2022-11-23', ['3263']);
    insertDocument(
      1,
      '23-05-001',
      '2023-05-29',
      '2023-05-29T00:01:00.000+00:00',
      ['2383875'],
    );
    // documents count too, even when their order is gone
    insertDocument(
      2,
      '19-03-001',
      '2019-03-12',
      '2019-03-12T00:01:00.000+00:00',
      ['1010b'],
    );

    applyMigration();

    expect(getArticles()).toEqual([
      // the earliest use of all orders and documents
      { id: '1010a', createdAt: '2019-03-30T00:00:00.000+00:00' },
      { id: '1010b', createdAt: '2019-03-12T00:00:00.000+00:00' },
      // never used
      { id: '15450', createdAt: '2020-01-01T00:00:00.000+00:00' },
      // in an order from 2019, so the same day as 1010a: one second later
      { id: '2383875', createdAt: '2019-03-30T00:00:01.000+00:00' },
      { id: '30005385', createdAt: '2026-02-28T00:00:00.000+00:00' },
      { id: '3263', createdAt: '2022-11-23T00:00:00.000+00:00' },
    ]);
  });

  it('keeps the creation time of articles created since the import', () => {
    insertArticle('1020b', '2026-04-12T10:58:27.113+00:00');
    insertArticle('181231', '2026-05-03T13:44:52.140+00:00');
    insertOrder(1, 'Auf10', '2024-10-02', ['181231']);

    applyMigration();

    expect(getArticles()).toEqual([
      { id: '1020b', createdAt: '2026-04-12T10:58:27.113+00:00' },
      { id: '181231', createdAt: '2026-05-03T13:44:52.140+00:00' },
    ]);
  });

  it('corrects the order date of Auf891 before dating the articles', () => {
    insertArticle('1010c', '2020-01-01T16:50:00.000+00:00');
    insertOrder(1, 'Auf891', '2006-04-21', ['1010c']);
    database.exec(
      `UPDATE "Order" SET paymentDueDate = '2006-04-28' WHERE id = 1`,
    );
    insertOrder(2, 'Auf892', '2023-10-28', ['1010c']);
    insertDocument(
      1,
      '06-04-001-K',
      '2023-10-11',
      '2023-10-11T00:01:00.000+00:00',
    );

    applyMigration();

    expect(
      database
        .prepare(
          'SELECT orderNumber, orderDate, paymentDueDate, createdAt FROM "Order" WHERE id = 1',
        )
        .get(),
    ).toEqual({
      orderNumber: 'Auf891',
      orderDate: '2023-10-11',
      paymentDueDate: '2023-10-18',
      createdAt: '2023-10-11T00:01:00.000+00:00',
    });
    expect(getArticles()).toEqual([
      { id: '1010c', createdAt: '2023-10-11T00:00:00.000+00:00' },
    ]);
    // the issued offer keeps its number
    expect(
      database.prepare('SELECT documentNumber FROM "Document"').get(),
    ).toEqual({ documentNumber: '06-04-001-K' });
  });

  it('leaves Auf891 untouched once its order date was corrected', () => {
    insertOrder(1, 'Auf891', '2023-10-12');

    applyMigration();

    expect(
      database
        .prepare('SELECT orderDate, createdAt FROM "Order" WHERE id = 1')
        .get(),
    ).toEqual({
      orderDate: '2023-10-12',
      createdAt: '2023-10-12T00:01:00.000+00:00',
    });
  });

  it('moves the creation time of document 26-04-001 to its document date', () => {
    insertDocument(
      1,
      '26-03-008',
      '2026-04-03',
      '2026-04-03T00:08:00.000+00:00',
    );
    insertDocument(
      2,
      '26-04-001',
      '2026-04-03',
      '2026-04-11T17:38:22.000+00:00',
    );

    applyMigration();

    expect(
      database
        .prepare(
          'SELECT documentNumber, createdAt, updatedAt FROM "Document" ORDER BY createdAt',
        )
        .all(),
    ).toEqual([
      {
        documentNumber: '26-03-008',
        createdAt: '2026-04-03T00:08:00.000+00:00',
        updatedAt: '2026-04-11T17:33:44.244+00:00',
      },
      {
        documentNumber: '26-04-001',
        createdAt: '2026-04-03T00:09:00.000+00:00',
        updatedAt: '2026-04-11T17:33:44.244+00:00',
      },
    ]);
  });
});

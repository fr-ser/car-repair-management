import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { MigrationTestDatabase } from './migration-helpers';

const MIGRATION = '20261225200000_remove_duplicate_records';

// one duplicate of each type, with the timestamps in the migration
const ORDER = {
  id: 1321,
  keptId: 1322,
  createdAt: '2026-10-08T04:12:40.003+00:00',
  updatedAt: '2026-10-08T04:12:40.034+00:00',
};
const CAR = {
  id: 362,
  keptId: 361,
  createdAt: '2026-07-19T14:22:41.594+00:00',
  updatedAt: '2026-07-19T14:22:41.606+00:00',
};
const CLIENT = {
  id: 252,
  keptId: 253,
  createdAt: '2026-09-06T15:02:22.656+00:00',
  updatedAt: '2026-09-06T15:02:22.666+00:00',
};
const LATER = '2026-12-01T10:00:00.000+00:00';

describe(`migration ${MIGRATION}`, () => {
  let testDatabase: MigrationTestDatabase;
  let database: DatabaseSync;

  beforeEach(() => {
    // the schema as it was before this migration
    testDatabase = new MigrationTestDatabase(MIGRATION);
    database = testDatabase.database;

    insertClient(1, LATER, LATER);
    insertClient(CLIENT.id, CLIENT.createdAt, CLIENT.updatedAt);
    insertClient(CLIENT.keptId, LATER, LATER);
    insertCar(1, LATER, LATER);
    insertCar(CAR.id, CAR.createdAt, CAR.updatedAt);
    insertCar(CAR.keptId, LATER, LATER);
    database.exec(`
      INSERT INTO "Article" (id, price, amount, description, updatedAt) VALUES
        ('OIL', 1, 10.450000000000005, 'Oil', '${LATER}'),
        ('WORK', 1, NULL, 'Without stock', '${LATER}');
    `);
    insertOrder(ORDER.id, ORDER.createdAt, ORDER.updatedAt);
    insertOrder(ORDER.keptId, LATER, LATER);
  });

  afterEach(() => {
    testDatabase.remove();
  });

  function insertClient(id: number, createdAt: string, updatedAt: string) {
    database
      .prepare(
        `INSERT INTO "Client" (id, firstName, lastName, createdAt, updatedAt) VALUES (?, 'Alex', NULL, ?, ?)`,
      )
      .run(id, createdAt, updatedAt);
  }

  function insertCar(id: number, createdAt: string, updatedAt: string) {
    database
      .prepare(
        `INSERT INTO "Car" (id, licensePlate, model, manufacturer, clientId, createdAt, updatedAt)
         VALUES (?, 'B-AB 123', 'Golf', 'VW', 1, ?, ?)`,
      )
      .run(id, createdAt, updatedAt);
  }

  function insertOrder(
    id: number,
    createdAt: string,
    updatedAt: string,
    { carId = 1, clientId = 1 } = {},
  ) {
    database
      .prepare(
        `INSERT INTO "Order" (id, title, orderDate, status, carId, clientId, createdAt, updatedAt)
         VALUES (?, 'Service', '2026-10-03', 'in_progress', ?, ?, ?, ?)`,
      )
      .run(id, carId, clientId, createdAt, updatedAt);
    database
      .prepare(
        `INSERT INTO "OrderPosition" (orderId, type, sortOrder, articleId, amount, updatedAt) VALUES
          (?, 'item', 0, 'OIL', 6.5, '${LATER}'),
          (?, 'item', 1, 'WORK', 2, '${LATER}'),
          (?, 'item', 2, NULL, NULL, '${LATER}')`,
      )
      .run(id, id, id);
  }

  function applyMigration() {
    testDatabase.applyMigrations();
    database = testDatabase.database;
  }

  const ids = (table: string) =>
    database
      .prepare(`SELECT id FROM "${table}" ORDER BY id`)
      .all()
      .map((row) => row.id);

  const stock = () =>
    database
      .prepare(`SELECT id, amount FROM "Article" ORDER BY id`)
      .all()
      .map((row) => [row.id, row.amount]);

  it('removes the unused copies and adds the stock of the order back', () => {
    applyMigration();

    expect(ids('Order')).toEqual([ORDER.keptId]);
    expect(ids('Car')).toEqual([1, CAR.keptId]);
    expect(ids('Client')).toEqual([1, CLIENT.keptId]);
    expect(stock()).toEqual([
      ['OIL', 16.95],
      ['WORK', null],
    ]);
    const positions = database
      .prepare(`SELECT DISTINCT orderId FROM "OrderPosition"`)
      .all();
    expect(positions.map((row) => row.orderId)).toEqual([ORDER.keptId]);
  });

  it('leaves no helper table behind', () => {
    applyMigration();

    expect(
      database
        .prepare(
          `SELECT name FROM sqlite_master WHERE name = '_DuplicateRecord'`,
        )
        .all(),
    ).toEqual([]);
  });

  it.each([
    [
      'has a document',
      `INSERT INTO "Document" (type, documentDate, orderId, carLicensePlate, carManufacturer, carModel, updatedAt)
       VALUES ('invoice', '2026-10-03', ${ORDER.id}, 'B-AB 123', 'VW', 'Golf', '${LATER}')`,
    ],
    [
      'was changed since',
      `UPDATE "Order" SET updatedAt = '${LATER}' WHERE id = ${ORDER.id}`,
    ],
    ['is the only copy left', `DELETE FROM "Order" WHERE id = ${ORDER.keptId}`],
  ])('keeps an order and its stock if it %s', (_, change) => {
    database.exec(change);

    applyMigration();

    expect(ids('Order')).toContain(ORDER.id);
    expect(stock()).toContainEqual(['OIL', 10.450000000000005]);
  });

  it.each([
    [
      'is used by an order',
      () => insertOrder(1, LATER, LATER, { carId: CAR.id }),
    ],
    [
      'was changed since',
      () =>
        database.exec(
          `UPDATE "Car" SET updatedAt = '${LATER}' WHERE id = ${CAR.id}`,
        ),
    ],
  ])('keeps a car if it %s', (_, change) => {
    change();

    applyMigration();

    expect(ids('Car')).toContain(CAR.id);
  });

  it.each([
    [
      'is used by an order',
      () => insertOrder(1, LATER, LATER, { clientId: CLIENT.id }),
    ],
    [
      'owns a car',
      () =>
        database.exec(`UPDATE "Car" SET clientId = ${CLIENT.id} WHERE id = 1`),
    ],
  ])('keeps a client if it %s', (_, change) => {
    change();

    applyMigration();

    expect(ids('Client')).toContain(CLIENT.id);
  });
});

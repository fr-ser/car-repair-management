import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const SCRIPT = resolve('scripts/1970-01-01-migrate.js');
const MIGRATIONS = resolve('prisma/migrations');
const INIT_MIGRATION = '20260411135010_init';
const MIGRATION = '20261205120000_harmonize_dates_and_timestamps';

function runMigrate(db: string, migrations: string) {
  const result = spawnSync(
    process.execPath,
    [SCRIPT, '--db', db, '--migrations', migrations],
    { encoding: 'utf8' },
  );
  expect(result.status, result.stderr).toBe(0);
}

describe(`migration ${MIGRATION}`, () => {
  let dir: string;
  let db: string;
  let database: DatabaseSync;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'harmonize-dates-'));
    db = join(dir, 'test.db');

    // create the database with the schema as it was before this migration
    const initOnly = join(dir, 'init-only');
    mkdirSync(initOnly);
    cpSync(join(MIGRATIONS, INIT_MIGRATION), join(initOnly, INIT_MIGRATION), {
      recursive: true,
    });
    cpSync(
      join(MIGRATIONS, 'migration_lock.toml'),
      join(initOnly, 'migration_lock.toml'),
    );
    runMigrate(db, initOnly);

    database = new DatabaseSync(db);
  });

  afterEach(() => {
    database.close();
    rmSync(dir, { recursive: true, force: true });
  });

  function applyMigration() {
    database.close();
    runMigrate(db, MIGRATIONS);
    database = new DatabaseSync(db);
  }

  function insertClient(values: {
    birthday?: string | null;
    createdAt?: string;
    updatedAt?: string;
  }) {
    const { lastInsertRowid } = database
      .prepare(
        'INSERT INTO "Client" (birthday, createdAt, updatedAt) VALUES (?, coalesce(?, CURRENT_TIMESTAMP), ?)',
      )
      .run(
        values.birthday ?? null,
        values.createdAt ?? null,
        values.updatedAt ?? '2026-01-01T00:00:00.000+00:00',
      );
    return Number(lastInsertRowid);
  }

  function getClient(id: number) {
    return database
      .prepare(
        'SELECT birthday, createdAt, updatedAt FROM "Client" WHERE id = ?',
      )
      .get(id);
  }

  it('rewrites all timestamp formats to the format Prisma writes', () => {
    const fromScript = insertClient({
      createdAt: '2026-04-11T10:00:00.123Z',
      updatedAt: '2026-04-11T10:00:00Z',
    });
    const fromDbDefault = insertClient({
      createdAt: '2026-04-11 10:00:00',
      updatedAt: '2026-04-11 10:00:00',
    });
    const fromPrisma = insertClient({
      createdAt: '2026-04-11T10:00:00.456+00:00',
      updatedAt: '2026-04-11T10:00:00.456+00:00',
    });
    const withOffset = insertClient({
      createdAt: '2026-04-11T12:00:00.000+02:00',
    });

    applyMigration();

    expect(getClient(fromScript)).toMatchObject({
      createdAt: '2026-04-11T10:00:00.123+00:00',
      updatedAt: '2026-04-11T10:00:00.000+00:00',
    });
    expect(getClient(fromDbDefault)).toMatchObject({
      createdAt: '2026-04-11T10:00:00.000+00:00',
      updatedAt: '2026-04-11T10:00:00.000+00:00',
    });
    expect(getClient(fromPrisma)).toMatchObject({
      createdAt: '2026-04-11T10:00:00.456+00:00',
      updatedAt: '2026-04-11T10:00:00.456+00:00',
    });
    expect(getClient(withOffset)).toMatchObject({
      createdAt: '2026-04-11T10:00:00.000+00:00',
    });
  });

  it.each([
    ['2019-07-03', '2019-07-03'],
    ['2019-7-3', '2019-07-03'],
    ['2019-12-3', '2019-12-03'],
    ['2019-7-31', '2019-07-31'],
    ['2019-07-03T00:00:00.000Z', '2019-07-03'],
    ['2019-07-03T23:30:00+02:00', '2019-07-03'],
    ['2019-07-03 10:00:00', '2019-07-03'],
    ['', null],
    ['  ', null],
    [null, null],
    // invalid values are left untouched
    ['2019-2-30', '2019-2-30'],
    ['2019-7-3-1', '2019-7-3-1'],
    ['03.07.2019', '03.07.2019'],
  ])('normalizes the date %j to %j', (input, expected) => {
    const id = insertClient({ birthday: input });

    applyMigration();

    expect(getClient(id)).toMatchObject({ birthday: expected });
  });

  it('normalizes the date columns of every table', () => {
    database.exec(`
      INSERT INTO "Client" (id, updatedAt) VALUES (1, '2026-01-01');
      INSERT INTO "Car" (id, licensePlate, model, manufacturer, firstRegistration, oilChangeDate, inspectionDate, timingBeltDate, updatedAt)
        VALUES (1, 'B-AB 123', 'Golf', 'VW', '2010-1-2', '2011-1-2', '2012-01-02T00:00:00Z', '', '2026-01-01');
      INSERT INTO "Order" (id, title, orderDate, status, paymentDueDate, carId, clientId, updatedAt)
        VALUES (1, 'Service', '2020-3-4', 'done', '2020-03-05T10:00:00Z', 1, 1, '2026-01-01');
      INSERT INTO "Document" (id, type, documentDate, orderId, paymentDueDate, carLicensePlate, carManufacturer, carModel, updatedAt)
        VALUES (1, 'invoice', '2020-03-04 12:00:00', 1, '', 'B-AB 123', 'VW', 'Golf', '2026-01-01');
    `);

    applyMigration();

    expect(
      database
        .prepare(
          'SELECT firstRegistration, oilChangeDate, inspectionDate, timingBeltDate FROM "Car"',
        )
        .get(),
    ).toEqual({
      firstRegistration: '2010-01-02',
      oilChangeDate: '2011-01-02',
      inspectionDate: '2012-01-02',
      timingBeltDate: null,
    });
    expect(
      database.prepare('SELECT orderDate, paymentDueDate FROM "Order"').get(),
    ).toEqual({ orderDate: '2020-03-04', paymentDueDate: '2020-03-05' });
    expect(
      database
        .prepare('SELECT documentDate, paymentDueDate FROM "Document"')
        .get(),
    ).toEqual({ documentDate: '2020-03-04', paymentDueDate: null });
    expect(
      database
        .prepare(
          `SELECT DISTINCT updatedAt FROM (
            SELECT updatedAt FROM "Client" UNION ALL SELECT updatedAt FROM "Car"
            UNION ALL SELECT updatedAt FROM "Order" UNION ALL SELECT updatedAt FROM "Document"
          )`,
        )
        .all(),
    ).toEqual([{ updatedAt: '2026-01-01T00:00:00.000+00:00' }]);
  });

  it('corrects known typos in production dates', () => {
    database.exec(`
      INSERT INTO "Client" (id, updatedAt) VALUES (1, '2026-01-01');
      INSERT INTO "Car" (id, carNumber, licensePlate, model, manufacturer, firstRegistration, updatedAt)
        VALUES (1, 'A246', 'B-AB 123', 'AMAROK', 'VW', '20219-08-28', '2026-01-01'),
               (2, 'A999', 'B-AB 999', 'AMAROK', 'VW', '20219-08-28', '2026-01-01');
      INSERT INTO "Order" (id, orderNumber, title, orderDate, status, paymentDueDate, carId, clientId, createdAt, updatedAt)
        VALUES (1, 'Auf204', 'Service', '0019-04-04', 'done', NULL, 1, 1, '0019-04-04T00:01:00.000Z', '2026-01-01'),
               (2, 'Auf1130', 'Service', '2025-01-08', 'done', '12025-12-15', 1, 1, '2025-01-08T00:01:00.000Z', '2026-01-01'),
               (3, 'Auf440', 'Service', '2020-09-21', 'done', NULL, 1, 1, '2020-09-21T00:01:00.000Z', '2026-01-01');
      INSERT INTO "Document" (id, type, documentDate, orderId, paymentDueDate, carLicensePlate, carManufacturer, carModel, updatedAt)
        VALUES (1, 'invoice', '2024-03-10', 2, '3202-02-26', 'B-AB 123', 'VW', 'AMAROK', '2026-01-01');
    `);

    applyMigration();

    expect(
      database
        .prepare(
          'SELECT orderNumber, orderDate, paymentDueDate, createdAt FROM "Order" ORDER BY id',
        )
        .all(),
    ).toEqual([
      {
        orderNumber: 'Auf204',
        orderDate: '2019-04-04',
        paymentDueDate: null,
        createdAt: '2019-04-04T00:01:00.000+00:00',
      },
      {
        orderNumber: 'Auf1130',
        orderDate: '2025-01-08',
        paymentDueDate: '2025-01-15',
        createdAt: '2025-01-08T00:01:00.000+00:00',
      },
      // a value that no longer matches the known typo stays untouched
      {
        orderNumber: 'Auf440',
        orderDate: '2020-09-21',
        paymentDueDate: null,
        createdAt: '2020-09-21T00:01:00.000+00:00',
      },
    ]);
    expect(
      database
        .prepare('SELECT carNumber, firstRegistration FROM "Car" ORDER BY id')
        .all(),
    ).toEqual([
      { carNumber: 'A246', firstRegistration: '2019-08-28' },
      { carNumber: 'A999', firstRegistration: '20219-08-28' },
    ]);
    // issued documents keep their snapshot values
    expect(
      database.prepare('SELECT paymentDueDate FROM "Document"').get(),
    ).toEqual({ paymentDueDate: '3202-02-26' });
  });
});

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { MigrationTestDatabase } from './migration-helpers';

const MIGRATION = '20261230130000_remove_client_birthday';

describe(`migration ${MIGRATION}`, () => {
  let testDatabase: MigrationTestDatabase;

  beforeEach(() => {
    testDatabase = new MigrationTestDatabase(MIGRATION);
  });
  afterEach(() => testDatabase.remove());

  it('removes only the birthday and keeps the client with the car', () => {
    const timestamp = '2026-12-01T10:00:00.000+00:00';
    testDatabase.database.exec(`
      INSERT INTO "Client" ("id", "clientNumber", "firstName", "birthday", "updatedAt")
      VALUES (7, 'K7', 'Alex', '1980-01-02', '${timestamp}');
      INSERT INTO "Car" ("id", "licensePlate", "model", "manufacturer", "clientId", "updatedAt")
      VALUES (3, 'B-XY 1', 'Golf', 'VW', 7, '${timestamp}');
    `);

    testDatabase.applyMigrations();

    const { database } = testDatabase;
    const client = database.prepare('SELECT * FROM "Client"').get()!;
    expect(client).toMatchObject({
      id: 7,
      clientNumber: 'K7',
      firstName: 'Alex',
      updatedAt: timestamp,
    });
    expect(client).not.toHaveProperty('birthday');
    expect(
      database.prepare('SELECT "clientId" FROM "Car" WHERE "id" = 3').get(),
    ).toEqual({ clientId: 7 });
  });
});

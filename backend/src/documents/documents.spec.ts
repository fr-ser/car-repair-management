import { ConfigService } from '@nestjs/config';
import Database from 'better-sqlite3';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { PrismaService } from '@/src/prisma/prisma.service';

import { DocumentsService } from './documents.service';

describe('DocumentsService integration', () => {
  let temporaryDirectory: string;
  let prisma: PrismaService;
  let service: DocumentsService;

  beforeAll(async () => {
    vi.stubEnv('DOC_VAT_ID', 'DE123456789');
    temporaryDirectory = await mkdtemp(join(tmpdir(), 'documents-test-'));
    const databasePath = join(temporaryDirectory, 'test.db');
    const database = new Database(databasePath);
    try {
      database.exec(
        await readFile(
          resolve('prisma/migrations/20260411135010_init/migration.sql'),
          'utf8',
        ),
      );
    } finally {
      database.close();
    }

    prisma = new PrismaService(
      new ConfigService({ DATABASE_URL: `file:${databasePath}` }),
    );
    service = new DocumentsService(prisma);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    if (temporaryDirectory) {
      await rm(temporaryDirectory, { recursive: true, force: true });
    }
    vi.unstubAllEnvs();
  });

  it('reuses a deleted invoice number without colliding with later invoices', async () => {
    const createInvoice = async () => {
      const order = await prisma.order.create({
        data: {
          title: 'Repair',
          orderDate: '2026-03-17',
          status: 'open',
          client: { create: { firstName: 'Alex', lastName: 'Smith' } },
          car: {
            create: {
              licensePlate: 'TEST 1',
              manufacturer: 'Example',
              model: 'Model',
            },
          },
          positions: {
            create: {
              type: 'item',
              sortOrder: 0,
              description: 'Repair',
              pricePerUnit: 10,
              amount: 1,
            },
          },
        },
      });
      return service.create({
        orderId: order.id,
        type: 'invoice',
        documentDate: '2026-03-17',
      });
    };

    const first = await createInvoice();
    const middle = await createInvoice();
    const last = await createInvoice();
    expect([
      first.documentNumber,
      middle.documentNumber,
      last.documentNumber,
    ]).toEqual(['26-03-001', '26-03-002', '26-03-003']);

    await service.remove(middle.id);
    const replacement = await createInvoice();

    expect(replacement.documentNumber).toBe('26-03-002');
    expect(
      await prisma.document.findMany({
        orderBy: { documentNumber: 'asc' },
        select: { id: true, documentNumber: true },
      }),
    ).toEqual([
      { id: first.id, documentNumber: '26-03-001' },
      { id: replacement.id, documentNumber: '26-03-002' },
      { id: last.id, documentNumber: '26-03-003' },
    ]);
  });
});

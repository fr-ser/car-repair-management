import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as pactum from 'pactum';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

import { CreateClientDto, UpdateClientDto } from '@/src/clients/client.dto';
import { AUTH_JWT_COOKIE_KEY } from '@/src/config';
import { PrismaService } from '@/src/prisma/prisma.service';

import { createTestClientApp, getValidJwt, resetDatabase } from './helpers';

describe('Clients e2e', () => {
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

  it('can create clients', async () => {
    const client: CreateClientDto = {
      firstName: 'Test',
      phoneNumber: '+491234567890',
      email: 'test@example.com',
    };

    await pactum
      .spec()
      .post('/api/clients')
      .withCookies(AUTH_JWT_COOKIE_KEY, await getValidJwt(app))
      .withBody(client)
      .expectStatus(201)
      .expectJsonLike(client);
  });

  it('can get clients', async () => {
    const clientDtos: CreateClientDto[] = [
      {
        firstName: 'Test',
        phoneNumber: '+49111111111',
        email: 'test@example.com',
      },
      {
        firstName: 'Test2',
        phoneNumber: '+49222222222',
        email: 'test2@example.com',
      },
    ];
    await prisma.client.createMany({
      data: clientDtos,
    });

    await pactum
      .spec()
      .get('/api/clients')
      .withCookies(AUTH_JWT_COOKIE_KEY, await getValidJwt(app))
      .withQueryParams({ page: 1, limit: 10 })
      .expectStatus(200)
      .expectJsonLike({
        data: clientDtos,
        meta: { totalItems: clientDtos.length },
      });
  });

  it('can get a single client with cars', async () => {
    const clientData: CreateClientDto = {
      firstName: 'Test',
      phoneNumber: '+49111111111',
      email: 'test@example.com',
    };
    const createdClient = await prisma.client.create({ data: clientData });
    await prisma.car.create({
      data: {
        licensePlate: 'AB-CD 123',
        manufacturer: 'BMW',
        model: 'M3',
        clientId: createdClient.id,
      },
    });

    await pactum
      .spec()
      .get(`/api/clients/${createdClient.id}`)
      .withCookies(AUTH_JWT_COOKIE_KEY, await getValidJwt(app))
      .expectStatus(200)
      .expectJsonLike({
        ...clientData,
        cars: [{ licensePlate: 'AB-CD 123', manufacturer: 'BMW', model: 'M3' }],
      });
  });

  it('can edit a client', async () => {
    const previousClient: CreateClientDto = {
      firstName: 'Test',
      phoneNumber: '+49111111111',
      email: 'test@example.com',
    };

    const createdClient = await prisma.client.create({ data: previousClient });

    const newFields: UpdateClientDto = {
      firstName: 'Test Updated',
      phoneNumber: '+49111111112',
      email: 'test_updated@example.com',
    };

    await pactum
      .spec()
      .patch(`/api/clients/${createdClient.id}`)
      .withCookies(AUTH_JWT_COOKIE_KEY, await getValidJwt(app))
      .withBody(newFields)
      .expectStatus(200)
      .expectJsonLike({ ...previousClient, ...newFields });
  });

  it('clears fields set to null on edit', async () => {
    const createdClient = await prisma.client.create({
      data: { firstName: 'Test', email: 'test@example.com', city: 'Berlin' },
    });

    await pactum
      .spec()
      .patch(`/api/clients/${createdClient.id}`)
      .withCookies(AUTH_JWT_COOKIE_KEY, await getValidJwt(app))
      .withBody({ city: null, phoneNumber: '0123', email: null })
      .expectStatus(200)
      .expectJsonLike({ city: null, email: null, phoneNumber: '0123' });
  });

  it('rejects an edit that leaves the client without a name or contact', async () => {
    const createdClient = await prisma.client.create({
      data: { firstName: 'Test', email: 'test@example.com' },
    });

    await pactum
      .spec()
      .patch(`/api/clients/${createdClient.id}`)
      .withCookies(AUTH_JWT_COOKIE_KEY, await getValidJwt(app))
      .withBody({ firstName: null })
      .expectStatus(400);
    await pactum
      .spec()
      .patch(`/api/clients/${createdClient.id}`)
      .withCookies(AUTH_JWT_COOKIE_KEY, await getValidJwt(app))
      .withBody({ email: null })
      .expectStatus(400);
  });
});

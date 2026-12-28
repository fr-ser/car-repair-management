import { describe, it } from 'vitest';

import { CreateClientDto, UpdateClientDto } from '@/src/clients/client.dto';

import { setupTestApp } from './helpers';

describe('Clients e2e', () => {
  const app = setupTestApp();

  it('can create clients', async () => {
    const client: CreateClientDto = {
      firstName: 'Test',
      phoneNumber: '+491234567890',
      email: 'test@example.com',
    };

    await app
      .asUser()
      .post('/api/clients')
      .withBody(client)
      .expectStatus(201)
      .expectJsonLike(client);
  });

  it('can get clients', async () => {
    const clients: CreateClientDto[] = [
      { firstName: 'Test', phoneNumber: '+49111111111' },
      { firstName: 'Test2', phoneNumber: '+49222222222' },
    ];
    await app.prisma.client.createMany({ data: clients });

    await app
      .asUser()
      .get('/api/clients')
      .withQueryParams({ page: 1, limit: 10 })
      .expectStatus(200)
      .expectJsonLike({ data: clients, meta: { totalItems: 2 } });
  });

  it('can get a single client with cars', async () => {
    const client = await app.prisma.client.create({
      data: { firstName: 'Test', email: 'test@example.com' },
    });
    const car = { licensePlate: 'AB-CD 123', manufacturer: 'BMW', model: 'M3' };
    await app.prisma.car.create({ data: { ...car, clientId: client.id } });

    await app
      .asUser()
      .get(`/api/clients/${client.id}`)
      .expectStatus(200)
      .expectJsonLike({ firstName: 'Test', cars: [car] });
  });

  it('can edit a client', async () => {
    const client = await app.prisma.client.create({
      data: { firstName: 'Test', lastName: 'Smith', email: 'test@example.com' },
    });
    const newFields: UpdateClientDto = {
      firstName: 'Test Updated',
      phoneNumber: '+49111111112',
    };

    await app
      .asUser()
      .patch(`/api/clients/${client.id}`)
      .withBody(newFields)
      .expectStatus(200)
      .expectJsonLike({
        ...newFields,
        lastName: 'Smith',
        email: 'test@example.com',
      });
  });

  it('clears fields set to null on edit', async () => {
    const client = await app.prisma.client.create({
      data: { firstName: 'Test', email: 'test@example.com', city: 'Berlin' },
    });

    await app
      .asUser()
      .patch(`/api/clients/${client.id}`)
      .withBody({ city: null, phoneNumber: '0123', email: null })
      .expectStatus(200)
      .expectJsonLike({ city: null, email: null, phoneNumber: '0123' });
  });

  it.each([{ firstName: null }, { email: null }])(
    'rejects an edit that leaves the client without a name or contact: %j',
    async (body) => {
      const client = await app.prisma.client.create({
        data: { firstName: 'Test', email: 'test@example.com' },
      });

      await app
        .asUser()
        .patch(`/api/clients/${client.id}`)
        .withBody(body)
        .expectStatus(400);
    },
  );

  it('deletes a client and keeps their car without an owner', async () => {
    const client = await app.prisma.client.create({
      data: { firstName: 'Test' },
    });
    const car = await app.prisma.car.create({
      data: {
        licensePlate: 'AB-CD 123',
        manufacturer: 'BMW',
        model: 'M3',
        clientId: client.id,
      },
    });

    await app.asUser().delete(`/api/clients/${client.id}`).expectStatus(200);
    await app
      .asUser()
      .get(`/api/cars/${car.id}`)
      .expectStatus(200)
      .expectJsonLike({ clientId: null });
  });
});

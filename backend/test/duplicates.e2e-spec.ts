import { beforeEach, describe, it } from 'vitest';

import { setupTestApp } from './helpers';

describe('Duplicates e2e', () => {
  const app = setupTestApp();

  beforeEach(async () => {
    await app.prisma.car.createMany({
      data: [
        {
          licensePlate: 'TÜ-A 18',
          manufacturer: 'VW',
          model: 'Golf',
          vin: 'WVWZZZ1KZAW000001',
        },
        // cars without a plate or VIN are not duplicates of each other
        { licensePlate: '- - -', manufacturer: 'BMW', model: 'M3' },
      ],
    });
    await app.prisma.client.createMany({
      data: [
        { firstName: 'Alex', lastName: 'Müller', phoneNumber: '1' },
        { company: 'Smith GmbH & Co. KG', phoneNumber: '2' },
      ],
    });
  });

  it.each([
    [{ licensePlate: 'tü a18' }, 1],
    [{ licensePlate: 'TÜ-A 1' }, 0],
    [{ vin: 'wvwzzz1kzaw000001' }, 1],
    [{ licensePlate: 'B-XY 1', vin: 'WVWZZZ1KZAW000001' }, 1],
    [{ licensePlate: 'TÜ-A 18', vin: 'WVWZZZ1KZAW000001' }, 1],
    [{ licensePlate: '-' }, 0],
    [{ vin: '' }, 0],
    [{}, 0],
  ])('finds cars with the same plate or VIN: %o', async (query, count) => {
    await app
      .asUser()
      .get(`/api/cars/duplicates?${new URLSearchParams(query)}`)
      .expectStatus(200)
      .expectJsonLength(count);
  });

  it.each([
    [{ firstName: 'alex', lastName: 'MÜLLER' }, 1],
    [{ firstName: 'Müller', lastName: 'Alex' }, 1],
    [{ lastName: 'Müller' }, 0],
    [{ firstName: 'Anna', lastName: 'Müller' }, 0],
    [{ company: 'Smith GmbH & Co KG' }, 1],
    [{ firstName: 'Anna', company: 'smith gmbh & co. kg' }, 1],
    [{}, 0],
  ])(
    'finds clients with the same name or company: %o',
    async (query, count) => {
      await app
        .asUser()
        .get(`/api/clients/duplicates?${new URLSearchParams(query)}`)
        .expectStatus(200)
        .expectJsonLength(count);
    },
  );
});

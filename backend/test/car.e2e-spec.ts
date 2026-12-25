import { beforeEach, describe, expect, it } from 'vitest';

import { CreateCarDto } from '@/src/cars/cars.dto';

import { setupTestApp } from './helpers';

describe('Cars e2e', () => {
  const app = setupTestApp();

  it('can create car with a proper carNumber', async () => {
    const car: CreateCarDto = {
      licensePlate: 'foo',
      manufacturer: 'bar',
      model: 'baz',
    };

    const result = await app
      .asUser()
      .post('/api/cars')
      .withBody(car)
      .expectStatus(201)
      .expectJsonLike(car)
      .returns('res.body');

    expect(result.carNumber).toBe(`A${result.id}`);
  });

  describe('search', () => {
    beforeEach(async () => {
      const [person, company] = await Promise.all([
        app.prisma.client.create({
          data: { firstName: 'Alexandra', lastName: 'Example' },
        }),
        app.prisma.client.create({ data: { company: 'Sample Company' } }),
      ]);
      await app.prisma.car.createMany({
        data: [
          { licensePlate: 'B-AB 1', clientId: person.id },
          { licensePlate: 'B-CD 2', clientId: company.id },
          { licensePlate: 'B-EF 3', clientId: null },
        ].map((car) => ({ ...car, manufacturer: 'VW', model: 'Golf' })),
      });
    });

    it.each([
      ['the license plate', 'cd 2', ['B-CD 2']],
      ['the first name of the owner', 'alexa', ['B-AB 1']],
      ['a name with a space after it', 'Alexandra ', ['B-AB 1']],
      ['the full name in any order', 'example alexandra', ['B-AB 1']],
      ['the company of the owner', 'sample', ['B-CD 2']],
      ['one word that fits and one that does not', 'alexandra sample', []],
      ['only a space', ' ', ['B-AB 1', 'B-CD 2', 'B-EF 3']],
    ])('finds cars by %s', async (_, search, expectedPlates) => {
      const body: { data: { licensePlate: string }[] } = await app
        .asUser()
        .get('/api/cars')
        .withQueryParams({ search })
        .expectStatus(200)
        .returns('res.body');
      const plates = body.data.map((car) => car.licensePlate);

      expect(plates.sort()).toEqual(expectedPlates);
    });

    it('returns the owner that the list shows', async () => {
      const body: { data: { licensePlate: string; client: unknown }[] } =
        await app
          .asUser()
          .get('/api/cars')
          .expectStatus(200)
          .returns('res.body');
      const owners = Object.fromEntries(
        body.data.map((car) => [car.licensePlate, car.client]),
      );

      expect(owners).toEqual({
        'B-AB 1': {
          clientNumber: null,
          firstName: 'Alexandra',
          lastName: 'Example',
          company: null,
        },
        'B-CD 2': {
          clientNumber: null,
          firstName: null,
          lastName: null,
          company: 'Sample Company',
        },
        'B-EF 3': null,
      });
    });
  });
});

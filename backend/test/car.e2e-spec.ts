import { describe, expect, it } from 'vitest';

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
      .asAdmin()
      .post('/api/cars')
      .withBody(car)
      .expectStatus(201)
      .expectJsonLike(car)
      .returns('res.body');

    expect(result.carNumber).toBe(`A${result.id}`);
  });
});

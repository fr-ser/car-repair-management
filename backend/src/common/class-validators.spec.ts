import { validate } from 'class-validator';
import { describe, expect, test } from 'vitest';

import {
  IsIsoDate,
  IsPercentString,
  RequireOneOf,
  isIsoDate,
} from './class-validators';

describe('RequireOneOf', () => {
  @RequireOneOf(['email', 'phone'])
  class ContactDto {
    email?: string;
    phone?: string;
    name?: string;
  }

  test('should pass validation when email is provided', async () => {
    const dto = new ContactDto();
    dto.email = 'test@example.com';
    dto.name = 'John Doe';

    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  test('should pass validation when phone is provided', async () => {
    const dto = new ContactDto();
    dto.phone = '+1234567890';
    dto.name = 'John Doe';

    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  test('should pass validation when both email and phone are provided', async () => {
    const dto = new ContactDto();
    dto.email = 'test@example.com';
    dto.phone = '+1234567890';
    dto.name = 'John Doe';

    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  test('should fail validation when neither email nor phone is provided', async () => {
    const dto = new ContactDto();
    dto.name = 'John Doe';

    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });

  test('should fail validation when both fields are empty strings', async () => {
    const dto = new ContactDto();
    dto.email = '';
    dto.phone = '';
    dto.name = 'John Doe';

    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });
});

describe('isIsoDate', () => {
  test.each([
    '2024-01-31',
    '2024-02-29',
    '1999-12-01',
    '1900-01-01',
    '2100-12-31',
  ])('accepts the ISO date %s', (value) => {
    expect(isIsoDate(value)).toBe(true);
  });

  test.each([
    '2024-1-31',
    '2024-01-1',
    '20240131',
    '2024-01',
    '2024-W05',
    '2024-02-30',
    '2023-02-29',
    '2024-13-01',
    '2024-01-31T00:00:00Z',
    '2024-01-31 10:00',
    '31.01.2024',
    '1899-12-31',
    '2101-01-01',
    '0019-04-04',
    '2222-12-19',
    '',
    20240131,
    null,
  ])('rejects %s', (value) => {
    expect(isIsoDate(value)).toBe(false);
  });
});

describe('IsIsoDate', () => {
  class DateDto {
    @IsIsoDate()
    date?: unknown;
  }

  test('passes validation for an ISO date', async () => {
    const dto = new DateDto();
    dto.date = '2024-01-31';

    expect(await validate(dto)).toHaveLength(0);
  });

  test('fails validation for a timestamp', async () => {
    const dto = new DateDto();
    dto.date = '2024-01-31T10:00:00.000Z';

    const errors = await validate(dto);
    expect(errors).toHaveLength(1);
    expect(errors[0].constraints).toEqual({
      isIsoDate:
        'date must be a valid date in the format YYYY-MM-DD between 1900 and 2100',
    });
  });
});

describe('IsPercentString', () => {
  class DiscountDto {
    @IsPercentString()
    discount: unknown;
  }

  test.each([
    ['0', true],
    ['12.5', true],
    ['100', true],
    ['100.1', false],
    ['-1', false],
    ['', false],
    ['ten', false],
    [10, false],
  ])('%j is valid: %s', async (discount, isValid) => {
    const errors = await validate(
      Object.assign(new DiscountDto(), { discount }),
    );
    expect(errors).toHaveLength(isValid ? 0 : 1);
  });
});

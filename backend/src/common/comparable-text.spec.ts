import { describe, expect, it } from 'vitest';

import {
  comparableName,
  comparablePhone,
  comparableText,
} from './comparable-text';

describe('comparableText', () => {
  it.each([
    ['OBB-TT 18', 'OBBTT18'],
    ['obb tt18', 'OBBTT18'],
    ['tü-a 1', 'TÜA1'],
    ['- - -', ''],
    [null, ''],
    [undefined, ''],
  ])('%s becomes "%s"', (text, expected) => {
    expect(comparableText(text)).toBe(expected);
  });
});

describe('comparableName', () => {
  it('ignores the order, the case and separators', () => {
    expect(comparableName('Alex', 'Müller')).toBe(
      comparableName('MÜLLER, alex', null),
    );
  });

  it('is different for another first name', () => {
    expect(comparableName('Alex', 'Smith')).not.toBe(
      comparableName('Anna', 'Smith'),
    );
  });

  it('is empty without a name', () => {
    expect(comparableName('', undefined, ' - ')).toBe('');
  });
});

describe('comparablePhone', () => {
  it.each([
    ['0151 / 234-567', '0151234567'],
    ['+49 151 234567', '0151234567'],
    ['+49 (0)151 234567', '0151234567'],
    ['0049151234567', '0151234567'],
    ['+33 616 45 53 09', '33616455309'],
    ['-/-', ''],
    ['0', ''],
    [null, ''],
  ])('%s becomes "%s"', (phone, expected) => {
    expect(comparablePhone(phone)).toBe(expected);
  });
});

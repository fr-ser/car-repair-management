import { describe, expect, it } from 'vitest';

import { comparableName, comparableText } from './comparable-text';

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

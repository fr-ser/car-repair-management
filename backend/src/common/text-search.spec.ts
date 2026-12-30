import { describe, expect, it } from 'vitest';

import { caseVariants, containsText } from './text-search';

describe('caseVariants', () => {
  it.each([
    ['Miller', ['Miller']],
    ['MÜLLER', ['MüLLER', 'MÜLLER']],
    ['Öläß', ['öläß', 'ölÄß', 'Öläß', 'ÖlÄß']],
    ['', ['']],
  ])('spells %j in upper and lower case', (text, variants) => {
    expect(caseVariants(text)).toEqual(variants);
  });

  it('limits the number of spellings', () => {
    expect(caseVariants('ü'.repeat(200))).toHaveLength(16);
  });
});

describe('containsText', () => {
  it('looks for every spelling in every field', () => {
    expect(containsText(['title', 'city'], 'ö')).toEqual([
      { title: { contains: 'ö' } },
      { city: { contains: 'ö' } },
      { title: { contains: 'Ö' } },
      { city: { contains: 'Ö' } },
    ]);
  });
});

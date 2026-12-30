import { describe, expect, it } from 'vitest';

import {
  createSimilarSearch,
  editDistance,
  findSimilar,
  foldText,
  licensePlateSimilarity,
  phoneticCode,
} from './similar-text';

const find = (search: string, texts: string[]) =>
  findSimilar(
    search,
    texts.map((text) => ({ item: text, text: foldText(text) })),
    { limit: 5 },
  );

describe('foldText', () => {
  it.each([
    ['Müller-Weiß', ['mueller', 'weiss']],
    ['Mu\u0308ller', ['mueller']], // a separate mark for the dots
    ['René', ['rene']],
    ['Крушинский', ['kruschinskij']],
    ['5 W-30', ['5', 'w', '30']],
    [' -/ ', []],
  ])('splits %j into plain words', (text, words) => {
    expect(foldText(text).words).toEqual(words);
  });
});

describe('phoneticCode', () => {
  it.each([
    ['mueller', '657'],
    ['muellerluedenscheidt', '65752682'],
    ['breschnew', '17863'],
    ['wikipedia', '3412'],
  ])('gives %s the code %s', (word, code) => {
    expect(phoneticCode(word)).toBe(code);
  });
});

describe('editDistance', () => {
  it.each([
    ['', 'abc', 3],
    ['same', 'same', 0],
    ['kitten', 'sitting', 3],
  ])('from %j to %j is %d', (from, to, distance) => {
    expect(editDistance(from, to)).toBe(distance);
  });
});

describe('findSimilar', () => {
  const names = ['Eugen Kruschinski', 'Anna Schmidt', 'Olga Mayer', 'Jo Bauer'];
  it.each([
    ['Krushinski', ['Eugen Kruschinski']],
    ['Крушинский', ['Eugen Kruschinski']],
    ['Евген Крушинский', ['Eugen Kruschinski']],
    ['Schmitt', ['Anna Schmidt']],
    ['Meier', ['Olga Mayer']],
    ['Fischer', []],
    ['', []],
  ])('finds the name %j', (search, found) => {
    expect(find(search, names)).toEqual(found);
  });

  const parts = [
    'Ölfilter für BMW',
    'Ölfilter',
    'Oelablassschraube für VAG',
    'Bremsbelagsatz VA für BMW',
    'Liqui Moly TOP TEC4200 5 W-30',
    'Castrol EDGE 5W30 LL',
    'Kugelgelenk rechs',
  ];
  it.each([
    ['Ölfilter BMW', ['Ölfilter für BMW', 'Ölfilter']],
    ['Öl Filter Audi', ['Ölfilter für BMW', 'Ölfilter']],
    ['Ölablassschraube', ['Oelablassschraube für VAG']],
    ['Kugelgelenk rechts', ['Kugelgelenk rechs']],
    ['5W30', ['Castrol EDGE 5W30 LL', 'Liqui Moly TOP TEC4200 5 W-30']],
    ['5W40', []], // another oil, not a typing mistake
  ])('finds the part %j', (search, found) => {
    expect(find(search, parts)).toEqual(found);
  });

  it('limits the matches and leaves out worse ones than asked for', () => {
    const items = ['Schmidt', 'Schmitt', 'Schmied'].map((item) => ({
      item,
      text: foldText(item),
    }));
    expect(findSimilar('Schmidt', items, { limit: 2 })).toHaveLength(2);
    expect(findSimilar('Schmidt', items, { limit: 5, minScore: 0.9 })).toEqual([
      'Schmidt',
    ]);
  });
});

describe('createSimilarSearch', () => {
  it('finds records with several searches, which do not affect each other', () => {
    const search = createSimilarSearch(
      ['Ölfilter BMW', 'Luftfilter VW', 'Bremsscheibe VW'].map((item) => ({
        item,
        text: foldText(item),
      })),
    );
    const options = { limit: 5 };
    expect(search('Oelfilter', options)).toEqual(['Ölfilter BMW']);
    expect(search('Bremsscheiben VW', options)).toEqual(['Bremsscheibe VW']);
    expect(search('Oelfilter', options)).toEqual(['Ölfilter BMW']);
    expect(search('', options)).toEqual([]);
  });
});

describe('licensePlateSimilarity', () => {
  it.each([
    ['B-AM 10', 'B AM10', 1],
    ['BAM 18', 'B AM10', 0.7],
    ['B AM 88', 'B AM10', 0],
  ])('compares %j and %j', (search, plate, similarity) => {
    expect(licensePlateSimilarity(search, plate)).toBe(similarity);
  });
});

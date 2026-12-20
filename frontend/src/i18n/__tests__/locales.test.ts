import { describe, expect, it } from 'vitest';

import de from '../locales/de';
import en from '../locales/en';

type Texts = { [key: string]: string | Texts };

/** All texts by their dotted key, e.g. "menu.clients" */
function flatten(texts: Texts, prefix = ''): Record<string, string> {
  return Object.entries(texts).reduce<Record<string, string>>(
    (result, [key, value]) => {
      const path = prefix ? `${prefix}.${key}` : key;
      return typeof value === 'string'
        ? { ...result, [path]: value }
        : { ...result, ...flatten(value, path) };
    },
    {},
  );
}

/** The interpolated values (e.g. "{{count}}") and the tags for components (e.g. "<link />") of a text */
function placeholders(text: string) {
  return (text.match(/{{\s*\w+\s*}}|<\/?\w+\s*\/?>/g) ?? []).sort();
}

const germanTexts = flatten(de);
const englishTexts = flatten(en);

describe('translations', () => {
  it('have the same keys in every language', () => {
    expect(Object.keys(englishTexts).sort()).toEqual(
      Object.keys(germanTexts).sort(),
    );
  });

  it('use the same placeholders in every language', () => {
    const mismatches = Object.keys(germanTexts).filter(
      (key) =>
        placeholders(englishTexts[key]).join() !==
        placeholders(germanTexts[key]).join(),
    );
    expect(mismatches).toEqual([]);
  });

  it('are not empty', () => {
    const empty = Object.keys(germanTexts).filter(
      (key) => !germanTexts[key].trim() || !englishTexts[key]?.trim(),
    );
    expect(empty).toEqual([]);
  });
});

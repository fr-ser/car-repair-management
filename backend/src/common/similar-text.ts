// Finds texts in spite of typing and hearing mistakes, for users who dictate and may not speak German well.
// All records are compared in memory for each search: the shop only has a few thousand. The production machine is slow
// and has little memory, so each different word is compared only once and nothing is kept after the search.

const LETTERS: Record<string, string> = {
  ä: 'ae',
  ö: 'oe',
  ü: 'ue',
  ß: 'ss',
  // Cyrillic, as names are usually written in German
  а: 'a',
  б: 'b',
  в: 'w',
  г: 'g',
  ґ: 'g',
  д: 'd',
  е: 'e',
  ё: 'jo',
  є: 'je',
  ж: 'sch',
  з: 's',
  и: 'i',
  й: 'j',
  і: 'i',
  ї: 'ji',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'ch',
  ц: 'z',
  ч: 'tsch',
  ш: 'sch',
  щ: 'schtsch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'ju',
  я: 'ja',
};

type FoldedText = {
  words: string[];
  /** All words without the spaces, as "5 W-30" is also written "5W30" */
  joined: string;
};

/** The words in lower case and in the letters a to z and digits, without punctuation */
export function foldText(text: string): FoldedText {
  let folded = text.toLowerCase();
  // most texts have only plain letters
  if (/[^\0-\x7f]/.test(folded)) {
    folded = folded
      .normalize('NFC')
      .replace(/[^\0-\x7f]/g, (letter) => LETTERS[letter] ?? letter)
      .normalize('NFD')
      .replace(/\p{M}/gu, '');
  }
  const words = folded.split(/[^a-z0-9]+/).filter(Boolean);
  return { words, joined: words.join('') };
}

/** Cologne phonetics (Kölner Phonetik): German words that sound alike get the same code */
export function phoneticCode(word: string): string {
  let code = '';
  let last = '';
  for (let index = 0; index < word.length; index++) {
    const digit = phoneticDigit(word, index);
    if (digit !== last && digit !== '') {
      // vowels only count at the start
      if (digit !== '0' || index === 0) code += digit;
      last = digit;
    }
  }
  return code;
}

function phoneticDigit(word: string, index: number): string {
  const letter = word[index];
  const before = word[index - 1] ?? '';
  const after = word[index + 1] ?? '';
  const isOneOf = (letters: string, other: string) =>
    other !== '' && letters.includes(other);

  if ('aeijouy'.includes(letter)) return '0';
  if (letter === 'h') return '';
  if (letter === 'b') return '1';
  if (letter === 'p') return after === 'h' ? '3' : '1';
  if (letter === 'd' || letter === 't') {
    return isOneOf('csz', after) ? '8' : '2';
  }
  if ('fvw'.includes(letter)) return '3';
  if ('gkq'.includes(letter)) return '4';
  if (letter === 'c') {
    if (isOneOf('sz', before)) return '8';
    const isHard = isOneOf(index === 0 ? 'ahkloqrux' : 'ahkoqux', after);
    return isHard ? '4' : '8';
  }
  if (letter === 'x') return isOneOf('ckq', before) ? '8' : '48';
  if (letter === 'l') return '5';
  if (letter === 'm' || letter === 'n') return '6';
  if (letter === 'r') return '7';
  if (letter === 's' || letter === 'z') return '8';
  return ''; // digits
}

/** The number of letters to add, remove or replace to get from one text to the other */
export function editDistance(from: string, to: string): number {
  let previous = Array.from({ length: to.length + 1 }, (_, index) => index);
  for (let row = 1; row <= from.length; row++) {
    const current = [row];
    for (let column = 1; column <= to.length; column++) {
      current.push(
        Math.min(
          previous[column] + 1,
          current[column - 1] + 1,
          previous[column - 1] + (from[row - 1] === to[column - 1] ? 0 : 1),
        ),
      );
    }
    previous = current;
  }
  return previous[to.length];
}

type Word = { text: string; hasDigit: boolean; code?: string };

const toWord = (text: string): Word => ({ text, hasDigit: /\d/.test(text) });

const codeOf = (word: Word) => (word.code ??= phoneticCode(word.text));

/** From 0 (different) to 1 (the same) */
function wordSimilarity(searched: Word, word: Word): number {
  const [from, to] = [searched.text, word.text];
  if (from === to) return 1;
  const isPart =
    from.length >= 3
      ? to.includes(from)
      : to.startsWith(from) || to.endsWith(from);
  if (isPart) return 0.9;
  if (to.length >= 4 && from.includes(to)) return 0.75;
  // numbers are either the same or something else
  if (searched.hasDigit || word.hasDigit) return 0;

  const longer = Math.max(from.length, to.length);
  const sameLength = Math.min(from.length, to.length) / longer;
  if (sameLength < 0.5) return 0;
  const soundsAlike =
    codeOf(searched).length >= 2 && codeOf(searched) === codeOf(word);
  // the letters cannot match better than the lengths, and comparing them is slow
  if (!soundsAlike && sameLength < 0.75) return 0;
  const sameLetters = 1 - editDistance(from, to) / longer;
  if (soundsAlike && sameLetters >= 0.5) return 0.8;
  return sameLetters >= 0.75 ? sameLetters * 0.85 : 0;
}

// at least most of the searched words have to be found
const MIN_SIMILARITY = 0.6;
// worse matches are only of use if there are no better ones
const MAX_DISTANCE_TO_BEST = 0.25;

type FindOptions<Item> = {
  limit: number;
  /** To leave out worse matches than those that are known already */
  minScore?: number;
  /** Another way to compare the item with the search */
  scoreMore?: (item: Item) => number;
};

/** Prepares records for one or more searches */
export function createSimilarSearch<Item>(
  records: { item: Item; text: FoldedText }[],
) {
  // the same words come up again and again, so the records only refer to them by their index
  const words: Word[] = [];
  const indexes = new Map<string, number>();
  const entries = records.map(({ item, text }) => ({
    item,
    joined: text.joined,
    words: text.words.map((word) => {
      let index = indexes.get(word);
      if (index === undefined) {
        index = words.push(toWord(word)) - 1;
        indexes.set(word, index);
      }
      return index;
    }),
  }));

  /** Compares the records with a search text; the results are from 0 (different) to 1 (all words found) */
  function scoreEntries(search: string): number[] {
    const { words: searchedWords, joined } = foldText(search);
    if (joined === '') return entries.map(() => 0);
    const scores = entries.map(() => 0);
    for (const searched of searchedWords) {
      const searchedWord = toWord(searched);
      const similarities = words.map((word) =>
        wordSimilarity(searchedWord, word),
      );
      entries.forEach((entry, index) => {
        let best = 0;
        for (const word of entry.words) {
          if (similarities[word] > best) best = similarities[word];
        }
        if (
          best < 0.9 &&
          searched.length >= 4 &&
          entry.joined.includes(searched)
        ) {
          best = 0.9;
        }
        scores[index] += best * searched.length;
      });
    }
    return entries.map((entry, index) =>
      entry.joined === joined ? 1 : scores[index] / joined.length,
    );
  }

  /** The records that match the search best, with the best first and otherwise in the given order */
  return function find(
    search: string,
    { limit, minScore = 0, scoreMore = () => 0 }: FindOptions<Item>,
  ): Item[] {
    const scores = scoreEntries(search);
    const scored = entries
      .map(({ item }, index) => ({
        item,
        // rounded, so that the given order decides between about the same matches
        score: Math.round(Math.max(scores[index], scoreMore(item)) * 10) / 10,
      }))
      .filter(({ score }) => score >= MIN_SIMILARITY);
    const best = scored.reduce((max, { score }) => Math.max(max, score), 0);
    const needed = Math.max(minScore, best - MAX_DISTANCE_TO_BEST);
    return scored
      .filter(({ score }) => score >= needed)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ item }) => item);
  };
}

/** One search, see createSimilarSearch */
export const findSimilar = <Item>(
  search: string,
  records: { item: Item; text: FoldedText }[],
  options: FindOptions<Item>,
): Item[] => createSimilarSearch(records)(search, options);

/** What a further match needs if the normal search has found records already */
export const minScoreBeside = (found: number) =>
  found > 0 ? 1 - MAX_DISTANCE_TO_BEST : 0;

/** A license plate with one letter or digit misheard; other spaces and hyphens are no difference */
export function licensePlateSimilarity(search: string, plate: string): number {
  const [searched, stored] = [foldText(search).joined, foldText(plate).joined];
  if (searched === stored) return 1;
  return stored.length >= 5 && editDistance(searched, stored) === 1 ? 0.7 : 0;
}

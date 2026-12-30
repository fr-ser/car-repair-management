/**
 * The letters and digits of a text in upper case, to compare what people write in different ways:
 * "OBB-TT 18" and "obb tt18" are the same license plate. A placeholder like "- - -" becomes empty.
 */
export function comparableText(text: string | null | undefined): string {
  return (text ?? '')
    .normalize('NFC')
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}

/** The words of a name in a fixed order, so "Alex Smith" and "Smith, Alex" are the same */
export function comparableName(
  ...names: (string | null | undefined)[]
): string {
  return names
    .filter((name) => name != null)
    .flatMap((name) => name.split(/[\s,]+/))
    .map(comparableText)
    .filter(Boolean)
    .sort()
    .join(' ');
}

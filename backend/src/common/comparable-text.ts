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

// a placeholder like "-/-" or "0" is no number
const MIN_PHONE_DIGITS = 6;

/** The digits of a phone number: "+49 (0)151 / 23-45" and "0151 2345" are the same. A placeholder becomes empty. */
export function comparablePhone(phone: string | null | undefined): string {
  const digits = (phone ?? '')
    .replace(/[^\d+]/g, '')
    .replace(/^(\+|00)490?/, '0')
    .replace(/\D/g, '');
  return digits.length >= MIN_PHONE_DIGITS ? digits : '';
}

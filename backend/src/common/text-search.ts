// Each further letter doubles the conditions of the query
const MAX_LETTERS = 4;

/**
 * The spellings of a text that SQLite needs to find it in upper and lower case: its LIKE only ignores the case of
 * the letters A to Z, so without this "MÜLLER" does not find "Müller".
 */
export function caseVariants(text: string): string[] {
  let variants = [''];
  let letters = 0;
  for (const letter of text) {
    const [lower, upper] = [letter.toLowerCase(), letter.toUpperCase()];
    const needsBoth =
      letter > '\x7f' &&
      lower !== upper &&
      upper.length === letter.length && // "ß" has no upper case of its own
      letters < MAX_LETTERS;
    if (needsBoth) letters++;
    const spellings = needsBoth ? [lower, upper] : [letter];
    variants = variants.flatMap((variant) =>
      spellings.map((spelling) => variant + spelling),
    );
  }
  return variants;
}

/** Prisma conditions, one of which is true if a field contains the text, for `OR` */
export function containsText<Field extends string>(
  fields: Field[],
  text: string,
) {
  return caseVariants(text).flatMap((contains) =>
    fields.map(
      (field) =>
        ({ [field]: { contains } }) as Partial<
          Record<Field, { contains: string }>
        >,
    ),
  );
}

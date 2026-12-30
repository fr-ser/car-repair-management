import { Prisma } from '@/src/generated/prisma/client';

import { comparableText } from './comparable-text';
import { caseVariants } from './text-search';

/**
 * SQL that is true if the column contains the license plate, with or without spaces and hyphens: "OBB-TT 18" finds
 * "OBB TT18". Null if the text cannot be a license plate, which has letters and digits.
 */
export function licensePlateMatches(
  column: Prisma.Sql,
  searchText: string,
): Prisma.Sql | null {
  const plate = comparableText(searchText);
  if (!/\p{L}/u.test(plate) || !/\p{N}/u.test(plate)) return null;
  const matches = caseVariants(plate).map(
    (text) =>
      Prisma.sql`REPLACE(REPLACE(${column}, ' ', ''), '-', '') LIKE ${`%${text}%`}`,
  );
  return Prisma.sql`(${Prisma.join(matches, ' OR ')})`;
}

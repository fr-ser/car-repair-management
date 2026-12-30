import { Prisma } from '@/src/generated/prisma/client';

import { containsText } from '@/src/common/text-search';

/** Every word must be in one of the names, so first and last name together find the client in any order */
export function clientNameMatches(searchText: string): Prisma.ClientWhereInput {
  return {
    AND: searchText.split(/\s+/).map((word) => ({
      OR: containsText(['firstName', 'lastName', 'company'], word),
    })),
  };
}

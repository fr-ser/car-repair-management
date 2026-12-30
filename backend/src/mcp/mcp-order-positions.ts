import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

import { Prisma } from '@/src/generated/prisma/client';

import { PositionType } from '@/src/orders/order.dto';

import { changedPosition } from './mcp-write-schemas';

type StoredPosition = {
  id: number;
  type: string;
  text: string | null;
  articleId: string | null;
  description: string | null;
  pricePerUnit: Prisma.Decimal | null;
  amount: Prisma.Decimal | null;
  discount: Prisma.Decimal | null;
};
type ChangedPosition = z.output<typeof changedPosition>;
type PositionFields = Omit<ChangedPosition, 'id'>;

const ITEM_FIELDS = [
  'articleId',
  'description',
  'pricePerUnit',
  'amount',
  'discount',
] as const;

/** Checks that the values are in the fields that are shown for this type, which the API does not */
export function checkPosition(position: PositionFields, index: number) {
  const { type, text, description } = position;
  let problem: string | undefined;
  if (type === PositionType.HEADING) {
    const itemFields = ITEM_FIELDS.filter((field) => position[field] != null);
    if (!text?.trim()) problem = 'a heading needs a text';
    else if (itemFields.length > 0) {
      problem = `a heading cannot have ${itemFields.join(', ')}`;
    }
  } else if (type === PositionType.ITEM) {
    if (text != null) problem = 'an item has a description instead of a text';
    else if (!description?.trim()) problem = 'an item needs a description';
  } else problem = 'a new position needs a type';

  if (problem) throw new BadRequestException(`positions.${index}: ${problem}`);
}

/**
 * The positions of an order after the change.
 * The API replaces all positions, so one that the assistant forgot would be lost: this is an error instead.
 */
export function mergePositions(
  stored: StoredPosition[],
  changes: ChangedPosition[] | undefined,
  removedIds: number[] = [],
): PositionFields[] {
  const sent: ChangedPosition[] =
    changes ??
    stored
      .filter(({ id }) => !removedIds.includes(id))
      .map(({ id }) => ({ id }));

  const storedById = new Map(stored.map((position) => [position.id, position]));
  const mentionedIds = [...sent.flatMap(({ id }) => id ?? []), ...removedIds];
  const unknownIds = mentionedIds.filter((id) => !storedById.has(id));
  if (unknownIds.length > 0) {
    throw new BadRequestException(
      `The order has no positions with the ids ${unknownIds.join(', ')}: read it again, as the ids are new after every change of the positions`,
    );
  }
  if (new Set(mentionedIds).size !== mentionedIds.length) {
    throw new BadRequestException(
      'Every position may only be sent or removed once',
    );
  }
  const missingIds = [...storedById.keys()].filter(
    (id) => !mentionedIds.includes(id),
  );
  if (missingIds.length > 0) {
    throw new BadRequestException(
      `The positions with the ids ${missingIds.join(', ')} are missing: send them too, or list them in removedPositionIds if the user wants to remove them`,
    );
  }

  return sent.map(({ id, ...fields }, index) => {
    const position = id === undefined ? undefined : storedById.get(id);
    const merged = position ? { ...toFields(position), ...fields } : fields;
    // stored positions may be older than the check
    if (!position || Object.keys(fields).length > 0) {
      checkPosition(merged, index);
    }
    return merged;
  });
}

function toFields(position: StoredPosition): PositionFields {
  return {
    type: position.type as PositionType,
    text: position.text,
    articleId: position.articleId,
    description: position.description,
    // never in exponential notation
    pricePerUnit: position.pricePerUnit?.toFixed() ?? null,
    amount: position.amount?.toFixed() ?? null,
    discount: position.discount?.toFixed() ?? null,
  };
}

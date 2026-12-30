import { BadRequestException, Injectable } from '@nestjs/common';

import { Client } from '@/src/generated/prisma/client';

import { comparableName, comparablePhone } from '@/src/common/comparable-text';
import {
  PaginatedResponseDto,
  SearchPaginationQueryDto,
} from '@/src/common/dto/pagination.dto';
import {
  findSimilar,
  foldText,
  minScoreBeside,
} from '@/src/common/similar-text';
import { containsText } from '@/src/common/text-search';
import { PrismaService } from '@/src/prisma/prisma.service';

import { clientNameMatches } from './client-name-search';
import {
  CLIENT_REQUIRED_ONE_OF,
  ClientDuplicatesQueryDto,
  CreateClientDto,
  UpdateClientDto,
} from './client.dto';

@Injectable()
export class ClientsService {
  constructor(private prisma: PrismaService) {}

  async create(createClientDto: CreateClientDto) {
    return this.prisma.$transaction(async (tx) => {
      const newClient = await tx.client.create({
        data: {
          ...createClientDto,
          clientNumber: '', // temporary placeholder
        },
      });

      // Update with the generated clientNumber
      return tx.client.update({
        where: { id: newClient.id },
        data: { clientNumber: `K${newClient.id}` },
      });
    });
  }

  async findAll(query: SearchPaginationQueryDto) {
    const { page, limit, search } = query;

    const where = search
      ? {
          OR: [
            ...containsText(['clientNumber'], search),
            clientNameMatches(search),
          ],
        }
      : {};

    const [total, data] = await Promise.all([
      this.prisma.client.count({ where }),
      this.prisma.client.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: query.skip,
        take: limit,
      }),
    ]);

    return new PaginatedResponseDto<Client>(data, total, { page, limit });
  }

  /** Clients whose name is spelled or sounds like the search text, without those that are found already */
  async findSimilar(search: string, foundIds: number[], limit: number) {
    const clients = await this.prisma.client.findMany({
      where: { id: { notIn: foundIds } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        clientNumber: true,
        firstName: true,
        lastName: true,
        company: true,
        street: true,
        city: true,
      },
    });
    return findSimilar(
      search,
      clients.map((client) => ({
        item: client,
        text: foldText(
          [client.firstName, client.lastName, client.company].join(' '),
        ),
      })),
      { limit, minScore: minScoreBeside(foundIds.length) },
    );
  }

  /**
   * The clients with the same full name or the same company, however they are written.
   * Two people can share a name, so this is a hint for the user and no rule for saving.
   *
   * Clients with one of the phone numbers follow. Only assistants look for them, as they often mishear names: families
   * share a number, so the web interface would warn too often.
   */
  async findDuplicates(
    query: ClientDuplicatesQueryDto,
    phoneNumbers: (string | null | undefined)[] = [],
  ) {
    const name = comparableName(query.firstName, query.lastName);
    const company = comparableName(query.company);
    const phones = new Set(phoneNumbers.map(comparablePhone).filter(Boolean));
    if (!name && !company && phones.size === 0) return [];

    // SQLite cannot compare them like this, and the shop only has a few hundred clients
    const clients = await this.prisma.client.findMany({
      orderBy: { createdAt: 'desc' },
    });
    const hasSameName = (client: Client) =>
      (name && comparableName(client.firstName, client.lastName) === name) ||
      (company && comparableName(client.company) === company);
    const hasSamePhone = (client: Client) =>
      [client.phoneNumber, client.landline].some((phone) =>
        phones.has(comparablePhone(phone)),
      );
    return [
      ...clients.filter(hasSameName),
      ...clients.filter(
        (client) => !hasSameName(client) && hasSamePhone(client),
      ),
    ];
  }

  findOne(id: number) {
    return this.prisma.client.findUniqueOrThrow({
      where: { id },
      include: { cars: true },
    });
  }

  update(id: number, updateClientDto: UpdateClientDto) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.client.findUniqueOrThrow({ where: { id } });
      // A partial update may not clear every field of a required group
      const merged: Record<string, unknown> = {
        ...existing,
        ...updateClientDto,
      };
      for (const fields of CLIENT_REQUIRED_ONE_OF) {
        if (!fields.some((field) => merged[field])) {
          throw new BadRequestException(
            `At least one of these fields (${fields.join(', ')}) must be provided`,
          );
        }
      }
      return tx.client.update({ where: { id }, data: updateClientDto });
    });
  }

  remove(id: number) {
    return this.prisma.client.delete({ where: { id } });
  }
}

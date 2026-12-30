import { BadRequestException, Injectable } from '@nestjs/common';

import { Client } from '@/src/generated/prisma/client';

import { comparableName } from '@/src/common/comparable-text';
import {
  PaginatedResponseDto,
  SearchPaginationQueryDto,
} from '@/src/common/dto/pagination.dto';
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

  /**
   * The clients with the same full name or the same company, however they are written.
   * Two people can share a name, so this is a hint for the user and no rule for saving.
   */
  async findDuplicates(query: ClientDuplicatesQueryDto) {
    const name = comparableName(query.firstName, query.lastName);
    const company = comparableName(query.company);
    if (!name && !company) return [];

    // SQLite cannot compare them like this, and the shop only has a few hundred clients
    const clients = await this.prisma.client.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return clients.filter(
      (client) =>
        (name && comparableName(client.firstName, client.lastName) === name) ||
        (company && comparableName(client.company) === company),
    );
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

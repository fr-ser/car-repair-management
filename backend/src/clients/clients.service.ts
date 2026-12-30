import { BadRequestException, Injectable } from '@nestjs/common';

import { Client } from '@/src/generated/prisma/client';

import {
  PaginatedResponseDto,
  SearchPaginationQueryDto,
} from '@/src/common/dto/pagination.dto';
import { containsText } from '@/src/common/text-search';
import { PrismaService } from '@/src/prisma/prisma.service';

import { clientNameMatches } from './client-name-search';
import {
  CLIENT_REQUIRED_ONE_OF,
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

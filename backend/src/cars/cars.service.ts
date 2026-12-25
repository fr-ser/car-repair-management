import { Injectable } from '@nestjs/common';

import { Prisma } from '@/src/generated/prisma/client';

import { PaginatedResponseDto } from '@/src/common/dto/pagination.dto';
import { PrismaService } from '@/src/prisma/prisma.service';

import { CarsQueryDto, CreateCarDto, UpdateCarDto } from './cars.dto';

// The search finds cars by these fields of the owner, so the list shows them
const carListInclude = {
  client: {
    select: {
      clientNumber: true,
      firstName: true,
      lastName: true,
      company: true,
    },
  },
};

@Injectable()
export class CarsService {
  constructor(private prisma: PrismaService) {}

  async create(createCarDto: CreateCarDto) {
    return this.prisma.$transaction(async (tx) => {
      const newCar = await tx.car.create({
        data: {
          ...createCarDto,
          carNumber: '', // temporary placeholder
        },
      });

      // Update with the generated carNumber
      return tx.car.update({
        where: { id: newCar.id },
        data: { carNumber: `A${newCar.id}` },
      });
    });
  }

  async findAll(query: CarsQueryDto) {
    const { page, limit, search, clientId } = query;

    const searchText = search?.trim();

    const where: Prisma.CarWhereInput = {
      ...(searchText
        ? {
            OR: [
              { carNumber: { contains: searchText } },
              { licensePlate: { contains: searchText } },
              { client: this._ownerMatches(searchText) },
            ],
          }
        : {}),
      ...(clientId != null ? { clientId } : {}),
    };

    const [total, data] = await Promise.all([
      this.prisma.car.count({ where }),
      this.prisma.car.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: query.skip,
        take: limit,
        include: carListInclude,
      }),
    ]);

    return new PaginatedResponseDto(data, total, { page, limit });
  }

  /** Every word must be in one of the names, so first and last name together find the owner in any order */
  private _ownerMatches(searchText: string): Prisma.ClientWhereInput {
    return {
      AND: searchText.split(/\s+/).map((word) => ({
        OR: [
          { firstName: { contains: word } },
          { lastName: { contains: word } },
          { company: { contains: word } },
        ],
      })),
    };
  }

  findOne(id: number) {
    return this.prisma.car.findUniqueOrThrow({
      where: { id },
      include: { client: true },
    });
  }

  update(id: number, updateCarDto: UpdateCarDto) {
    return this.prisma.car.update({
      where: { id },
      data: updateCarDto,
    });
  }

  remove(id: number) {
    return this.prisma.car.delete({ where: { id } });
  }
}

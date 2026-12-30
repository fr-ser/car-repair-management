import { Injectable } from '@nestjs/common';

import { Prisma } from '@/src/generated/prisma/client';

import { clientNameMatches } from '@/src/clients/client-name-search';
import { comparableText } from '@/src/common/comparable-text';
import { PaginatedResponseDto } from '@/src/common/dto/pagination.dto';
import {
  findSimilar,
  foldText,
  licensePlateSimilarity,
  minScoreBeside,
} from '@/src/common/similar-text';
import { containsText } from '@/src/common/text-search';
import { PrismaService } from '@/src/prisma/prisma.service';

import {
  CarDuplicatesQueryDto,
  CarsQueryDto,
  CreateCarDto,
  UpdateCarDto,
} from './cars.dto';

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
              ...containsText(['carNumber', 'licensePlate'], searchText),
              { client: clientNameMatches(searchText) },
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

  /**
   * Cars whose license plate, make, model or owner is spelled or sounds like the search text, without those that are
   * found already
   */
  async findSimilar(
    search: string,
    foundIds: number[],
    limit: number,
    clientId?: number,
  ) {
    const cars = await this.prisma.car.findMany({
      where: { id: { notIn: foundIds }, clientId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        carNumber: true,
        licensePlate: true,
        manufacturer: true,
        model: true,
        clientId: true,
        ...carListInclude,
      },
    });
    return findSimilar(
      search,
      cars.map((car) => ({
        item: car,
        text: foldText(
          [
            car.licensePlate,
            car.manufacturer,
            car.model,
            car.client?.firstName,
            car.client?.lastName,
            car.client?.company,
          ].join(' '),
        ),
      })),
      {
        limit,
        minScore: minScoreBeside(foundIds.length),
        scoreMore: ({ licensePlate }) =>
          licensePlateSimilarity(search, licensePlate),
      },
    );
  }

  /**
   * The cars with the same license plate or VIN, however they are written.
   * A plate can also belong to another car by now, so this is a hint for the user and no rule for saving.
   */
  async findDuplicates(query: CarDuplicatesQueryDto) {
    const licensePlate = comparableText(query.licensePlate);
    const vin = comparableText(query.vin);
    if (!licensePlate && !vin) return [];

    // SQLite cannot compare them like this, and the shop only has a few hundred cars
    const cars = await this.prisma.car.findMany({
      orderBy: { createdAt: 'desc' },
      include: carListInclude,
    });
    return cars.filter(
      (car) =>
        (licensePlate && comparableText(car.licensePlate) === licensePlate) ||
        (vin && comparableText(car.vin) === vin),
    );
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

import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import dayjs from 'dayjs';

import { Prisma } from '@/src/generated/prisma/client';

import { PaginatedResponseDto } from '@/src/common/dto/pagination.dto';
import { licensePlateMatches } from '@/src/common/license-plate-search';
import { containsText } from '@/src/common/text-search';
import type { CarsAndClients } from '@/src/orders/orders.service';
import { PrismaService } from '@/src/prisma/prisma.service';

import {
  PdfFile,
  createDocumentPdf,
  documentPdfFilename,
} from './document-pdf';
import {
  CreateDocumentDto,
  DOCUMENT_TYPE,
  DocumentsQueryDto,
} from './document.dto';
import { renderMultiplePDF } from './renderPDF';
import { buildZugferdInvoiceData } from './zugferd';

const MAX_NUMBER_ATTEMPTS = 3;

const orderForDocumentInclude = {
  positions: { orderBy: { sortOrder: 'asc' as const } },
  car: true,
  client: true,
};
type OrderForDocument = Prisma.OrderGetPayload<{
  include: typeof orderForDocumentInclude;
}>;

const documentInclude = {
  positions: { orderBy: { sortOrder: 'asc' as const } },
};

@Injectable()
export class DocumentsService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateDocumentDto) {
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: orderForDocumentInclude,
    });

    if (!order) {
      throw new NotFoundException(`Order ${dto.orderId} not found`);
    }

    // local calendar date: toISOString() would give yesterday's date shortly after midnight
    const documentDate = dto.documentDate ?? dayjs().format('YYYY-MM-DD');

    // Two documents created at the same time can pick the same number; the unique index
    // rejects the second one, which then retries with the next free number.
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.createWithNextNumber(dto, order, documentDate);
      } catch (error) {
        const isNumberTaken =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002';
        if (!isNumberTaken || attempt >= MAX_NUMBER_ATTEMPTS) throw error;
      }
    }
  }

  private async createWithNextNumber(
    dto: CreateDocumentDto,
    order: OrderForDocument,
    documentDate: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      // Generate document number: YY-MM-### (offer gets -K suffix)
      const yy = documentDate.slice(2, 4);
      const mm = documentDate.slice(5, 7);
      const prefix = `${yy}-${mm}-`;

      const existingDocuments = await tx.document.findMany({
        where: { documentNumber: { startsWith: prefix } },
        select: { documentNumber: true },
      });
      const usedNumbers = new Set(
        existingDocuments.flatMap(({ documentNumber }) => {
          const match = documentNumber
            ?.slice(prefix.length)
            .match(/^(\d+)(?:-K)?$/);
          return match ? [Number(match[1])] : [];
        }),
      );
      let nextNumber = 1;
      while (usedNumbers.has(nextNumber)) {
        nextNumber++;
      }
      const seq = String(nextNumber).padStart(3, '0');
      const isOffer = dto.type === DOCUMENT_TYPE.OFFER;
      const documentNumber = isOffer ? `${prefix}${seq}-K` : `${prefix}${seq}`;

      const data = {
        documentNumber,
        type: dto.type,
        documentDate,
        orderId: order.id,
        paymentMethod: order.paymentMethod,
        paymentDueDate: order.paymentDueDate,
        clientNumber: order.client.clientNumber,
        clientCompany: order.client.company?.trim() ?? null,
        clientFirstName: order.client.firstName?.trim() ?? null,
        clientLastName: order.client.lastName?.trim() ?? null,
        clientStreet: order.client.street,
        clientPostalCode: order.client.postalCode,
        clientCity: order.client.city,
        carLicensePlate: order.car.licensePlate,
        carManufacturer: order.car.manufacturer.trim(),
        carModel: order.car.model.trim(),
        carVin: order.car.vin,
        carMileage: order.kmStand,
        positions: {
          create: order.positions.map((p) => ({
            type: p.type,
            sortOrder: p.sortOrder,
            text: p.text,
            articleId: p.articleId?.trim() ?? null,
            description: p.description?.trim() ?? null,
            pricePerUnit: p.pricePerUnit,
            amount: p.amount,
            discount: p.discount,
          })),
        },
      };

      if (!isOffer) {
        await this.checkHasNoInvoice(tx, order.id);
        // just to validate that it is possible or throw otherwise
        buildZugferdInvoiceData({ ...data, positions: data.positions.create });
      }

      const document = await tx.document.create({
        data,
        include: documentInclude,
      });

      return document;
    });
  }

  /** Not done by a unique index, as some old orders have two invoices (ADR-016) */
  private async checkHasNoInvoice(
    tx: Prisma.TransactionClient,
    orderId: number,
  ) {
    const invoice = await tx.document.findFirst({
      where: { orderId, type: DOCUMENT_TYPE.INVOICE },
      select: { documentNumber: true },
    });
    if (invoice) {
      throw new ConflictException(
        `The order already has the invoice ${invoice.documentNumber}, which has to be deleted before a new one is created`,
      );
    }
  }

  async findAll(query: DocumentsQueryDto, of?: CarsAndClients) {
    const { page, limit, search, type, orderId } = query;

    const where: Prisma.DocumentWhereInput = { type, orderId };
    if (search) {
      where.OR = [
        ...containsText(['documentNumber', 'carLicensePlate'], search),
        // every word must be in one of the names, as in the search of the clients
        {
          AND: search.split(/\s+/).map((word) => ({
            OR: containsText(
              ['clientFirstName', 'clientLastName', 'clientCompany'],
              word,
            ),
          })),
        },
        { id: { in: await this.findIdsByLicensePlate(search) } },
      ];
    }
    if (of) {
      const orders = await this.prisma.order.findMany({
        where: {
          OR: [
            { carId: { in: of.carIds } },
            { clientId: { in: of.clientIds } },
          ],
        },
        select: { id: true },
      });
      where.AND = { orderId: { in: orders.map(({ id }) => id) } };
    }

    const [total, data] = await Promise.all([
      this.prisma.document.count({ where }),
      this.prisma.document.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: query.skip,
        take: limit,
      }),
    ]);

    return new PaginatedResponseDto(data, total, { page, limit });
  }

  private async findIdsByLicensePlate(search: string): Promise<number[]> {
    const matches = licensePlateMatches(Prisma.sql`"carLicensePlate"`, search);
    if (!matches) return [];
    const documents = await this.prisma.$queryRaw<{ id: number }[]>`
      SELECT "id" FROM "Document" WHERE ${matches}`;
    return documents.map(({ id }) => id);
  }

  async findByOrderId(orderId: number) {
    return this.prisma.document.findMany({
      where: { orderId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: number) {
    return this.prisma.document.findUniqueOrThrow({
      where: { id },
      include: documentInclude,
    });
  }

  async remove(id: number) {
    return this.prisma.document.delete({ where: { id } });
  }

  async getPdf(id: number): Promise<PdfFile> {
    const document = await this.findOne(id);
    return {
      filename: documentPdfFilename(document),
      content: await createDocumentPdf(document),
    };
  }

  async getBulkPdf(ids: number[]): Promise<Buffer> {
    const documents = await this.prisma.document.findMany({
      where: { id: { in: ids } },
      include: documentInclude,
      orderBy: { documentNumber: 'asc' },
    });

    return renderMultiplePDF(documents);
  }
}

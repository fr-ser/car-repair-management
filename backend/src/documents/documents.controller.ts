import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';

import { AnyUser } from '@/src/auth/auth.decorator';

import { sendPdf } from './document-pdf';
import {
  BulkPdfDto,
  CreateDocumentDto,
  DocumentsQueryDto,
} from './document.dto';
import { DocumentsService } from './documents.service';

@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Post()
  create(@Body() createDocumentDto: CreateDocumentDto) {
    return this.documentsService.create(createDocumentDto);
  }

  @AnyUser() // only reads, and is a POST to send the ids in the body
  @Post('bulk-pdf')
  async getBulkPdf(@Body() dto: BulkPdfDto, @Res() res: Response) {
    const content = await this.documentsService.getBulkPdf(dto.ids);
    sendPdf(res, { filename: 'Dokumente.pdf', content });
  }

  @Get()
  findAll(@Query() query: DocumentsQueryDto) {
    return this.documentsService.findAll(query);
  }

  @Get('by-order/:orderId')
  findByOrderId(@Param('orderId', ParseIntPipe) orderId: number) {
    return this.documentsService.findByOrderId(orderId);
  }

  @Get(':id/pdf')
  async getPdf(@Param('id', ParseIntPipe) id: number, @Res() res: Response) {
    sendPdf(res, await this.documentsService.getPdf(id));
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.documentsService.findOne(id);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.documentsService.remove(id);
  }
}

import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';

import {
  ClientDuplicatesQueryDto,
  CreateClientDto,
  UpdateClientDto,
} from '@/src/clients/client.dto';
import { ClientsService } from '@/src/clients/clients.service';
import { SearchPaginationQueryDto } from '@/src/common/dto/pagination.dto';

@Controller('clients')
export class ClientsController {
  constructor(private readonly clientService: ClientsService) {}

  @Post()
  async create(@Body() createClientDto: CreateClientDto) {
    return await this.clientService.create(createClientDto);
  }

  @Get()
  async get(@Query() query: SearchPaginationQueryDto) {
    return await this.clientService.findAll(query);
  }

  @Get('duplicates')
  async getDuplicates(@Query() query: ClientDuplicatesQueryDto) {
    return await this.clientService.findDuplicates(query);
  }

  @Get(':id')
  async getOne(@Param('id') id: number) {
    return await this.clientService.findOne(id);
  }

  @Patch(':id')
  async update(
    @Param('id') id: number,
    @Body() updateClientDto: UpdateClientDto,
  ) {
    return await this.clientService.update(id, updateClientDto);
  }

  @Delete(':id')
  async delete(@Param('id') id: number) {
    return await this.clientService.remove(id);
  }
}

import { PartialType } from '@nestjs/mapped-types';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

import {
  IsIsoDate,
  IsPercentString,
  queryParamToBoolean,
} from '@/src/common/class-validators';
import { SearchPaginationQueryDto } from '@/src/common/dto/pagination.dto';

export class OrdersListQueryDto extends SearchPaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  clientId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  carId?: number;
}

export class NotInvoicedOrdersQueryDto extends SearchPaginationQueryDto {
  /** Also leave out the orders with an offer (Kostenvoranschlag) */
  @IsOptional()
  @Transform(queryParamToBoolean)
  @IsBoolean()
  withoutOffer: boolean = false;
}

export enum OrderStatus {
  IN_PROGRESS = 'in_progress',
  DONE = 'done',
  CANCELLED = 'cancelled',
}

export enum PaymentMethod {
  CASH = 'cash',
  BANK_TRANSFER = 'bank_transfer',
}

export enum PositionType {
  HEADING = 'heading',
  ITEM = 'item',
}

export class CreateOrderPositionDto {
  @IsEnum(PositionType)
  declare type: PositionType;

  @IsInt()
  @Min(0)
  declare sortOrder: number;

  @IsOptional()
  @IsString()
  text?: string;

  @IsOptional()
  @IsString()
  articleId?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsNumberString()
  pricePerUnit?: string;

  @IsOptional()
  @IsNumberString()
  amount?: string;

  @IsOptional()
  @IsPercentString()
  discount?: string;
}

export class CreateOrderDto {
  @IsNotEmpty()
  @IsString()
  declare title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsIsoDate()
  declare orderDate: string;

  @IsOptional()
  @IsNumberString()
  kmStand?: string;

  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;

  @IsOptional()
  @IsIsoDate()
  paymentDueDate?: string;

  @IsInt()
  declare carId: number;

  @IsInt()
  declare clientId: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateOrderPositionDto)
  positions?: CreateOrderPositionDto[];
}

export class UpdateOrderDto extends PartialType(CreateOrderDto) {}

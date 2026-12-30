import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  Validate,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

import { IsIsoDate } from '@/src/common/class-validators';
import { SearchPaginationQueryDto } from '@/src/common/dto/pagination.dto';

export class CarsQueryDto extends SearchPaginationQueryDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  clientId?: number;
}

export class CarDuplicatesQueryDto {
  @IsOptional()
  @IsString()
  licensePlate?: string;

  @IsOptional()
  @IsString()
  vin?: string;
}

@ValidatorConstraint({ name: 'tireFormat', async: false })
export class TireFormat implements ValidatorConstraintInterface {
  validate(text: string) {
    return /^\d{3}\/\d{2} R\d{2}C? \d{2,3}[A-Z]( RF)?$/.test(text);
  }
  defaultMessage() {
    return 'Invalid tire format. Expected format: 195/60 R16 93H or 205/75 R16C 113R';
  }
}

export class CreateCarDto {
  @IsString()
  @IsNotEmpty()
  declare licensePlate: string;

  @IsString()
  @IsNotEmpty()
  declare manufacturer: string;

  @IsString()
  @IsNotEmpty()
  declare model: string;

  @IsString()
  @IsOptional()
  engineCapacity?: string;

  @IsIsoDate()
  @IsOptional()
  firstRegistration?: string;

  @IsString()
  @IsOptional()
  color?: string;

  @IsString()
  @IsOptional()
  comment?: string;

  @IsString()
  @IsOptional()
  fuelType?: string;

  @IsString()
  @IsOptional()
  enginePower?: string;

  @IsIsoDate()
  @IsOptional()
  oilChangeDate?: string;

  @IsNumber()
  @IsOptional()
  oilChangeKm?: number;

  @IsString()
  @IsOptional()
  @Validate(TireFormat)
  tires?: string;

  @IsIsoDate()
  @IsOptional()
  inspectionDate?: string;

  @IsString()
  @IsOptional()
  vin?: string;

  @IsNumber()
  @IsOptional()
  timingBeltKm?: number;

  @IsIsoDate()
  @IsOptional()
  timingBeltDate?: string;

  @IsString()
  @IsOptional()
  documentField2?: string;

  @IsString()
  @IsOptional()
  documentField3?: string;

  @IsOptional()
  @IsNumber()
  clientId?: number | null;
}

export class UpdateCarDto extends PartialType(CreateCarDto) {}

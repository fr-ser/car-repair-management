import { OmitType, PartialType } from '@nestjs/mapped-types';
import {
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateArticleDto {
  @IsNotEmpty()
  @IsString()
  declare id: string;

  @IsString()
  declare description: string;

  @IsNotEmpty()
  @IsNumberString()
  declare price: string;

  @IsOptional()
  @IsNumberString()
  amount?: string;
}

// The id is the primary key that order positions refer to by value, so it cannot change
export class UpdateArticleDto extends PartialType(
  OmitType(CreateArticleDto, ['id'] as const),
) {}

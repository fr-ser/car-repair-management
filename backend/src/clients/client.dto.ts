import { PartialType } from '@nestjs/mapped-types';
import { IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';

import { IsIsoDate } from '@/src/common/class-validators';
import { RequireOneOf } from '@/src/common/class-validators';

@RequireOneOf(['firstName', 'lastName', 'company'])
@RequireOneOf(['email', 'landline', 'phoneNumber'])
export class CreateClientDto {
  @IsOptional()
  @IsNotEmpty()
  @IsString()
  firstName?: string;

  @IsOptional()
  @IsNotEmpty()
  @IsString()
  lastName?: string;

  @IsOptional()
  @IsString()
  company?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  landline?: string;

  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @IsOptional()
  @IsString()
  postalCode?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  street?: string;

  @IsOptional()
  @IsIsoDate()
  birthday?: string;

  @IsOptional()
  @IsString()
  comment?: string;
}

export class UpdateClientDto extends PartialType(CreateClientDto) {}

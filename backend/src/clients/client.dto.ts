import { PartialType } from '@nestjs/mapped-types';
import { IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';

import { RequireOneOf } from '@/src/common/class-validators';

// A client needs a name and a way to contact them; UpdateClientDto is checked in ClientsService.update
export const CLIENT_REQUIRED_ONE_OF: string[][] = [
  ['firstName', 'lastName', 'company'],
  ['email', 'landline', 'phoneNumber'],
];

@RequireOneOf(CLIENT_REQUIRED_ONE_OF[0])
@RequireOneOf(CLIENT_REQUIRED_ONE_OF[1])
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
  @IsString()
  comment?: string;
}

export class ClientDuplicatesQueryDto {
  @IsOptional()
  @IsString()
  firstName?: string;

  @IsOptional()
  @IsString()
  lastName?: string;

  @IsOptional()
  @IsString()
  company?: string;
}

export class UpdateClientDto extends PartialType(CreateClientDto) {}

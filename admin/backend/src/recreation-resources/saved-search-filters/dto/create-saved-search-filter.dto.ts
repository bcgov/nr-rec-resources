import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateSavedSearchFilterDto {
  @ApiProperty({ maxLength: 100, example: 'Kamloops recreation sites' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  @ApiProperty({
    description:
      'Structured search filters (excluding free-text and pagination)',
    type: Object,
  })
  @IsObject()
  filters: Record<string, unknown>;

  @ApiProperty({
    type: [String],
    example: ['rec_resource_id', 'name', 'district'],
  })
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  columns: string[];

  @ApiProperty({ example: 'name:asc' })
  @IsString()
  @MaxLength(40)
  sort: string;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  is_default?: boolean;
}

import { ApiProperty } from '@nestjs/swagger';

export enum RecreationResourceMaintenanceStandardCode {
  U = 'U', // User maintained
  M = 'M', // Maintained
}

export class RecreationNaturalResourceDto {
  org_unit_code: string;
  org_unit_name: string;
}

export class RecreationActivityDto {
  @ApiProperty({
    description: 'Unique code identifying the recreation activity',
    example: 'HIKING',
  })
  recreation_activity_code: number;

  @ApiProperty({
    description: 'Detailed description of the activity',
    example: 'Hiking trails available for all skill levels',
  })
  description: string;

  @ApiProperty({
    description: 'Whether this activity is an accessible activity',
    type: Boolean,
    example: false,
    required: false,
    nullable: true,
  })
  is_accessible?: boolean | null;

  @ApiProperty({
    description: 'Additional details about the accessible activity',
    type: String,
    example: 'Adaptive mountain biking trails with wide paths',
    required: false,
    nullable: true,
  })
  details?: string | null;
}

export class RecreationSubAccessCodeDto {
  @ApiProperty({
    description: 'Unique code identifying the sub-access method',
    example: '4W',
  })
  code: string;

  @ApiProperty({
    description: 'Description of the sub-access method',
    example: '4 wheel drive',
  })
  description: string;
}

export class RecreationAccessCodeDto {
  @ApiProperty({
    description: 'Unique code identifying the access method',
    example: 'R', // Road
  })
  code: string;

  @ApiProperty({
    description: 'Description of the access method',
    example: 'Road',
  })
  description: string;

  @ApiProperty({
    description: 'List of sub-access codes associated with this access code',
    type: [RecreationSubAccessCodeDto],
  })
  sub_access_codes: RecreationSubAccessCodeDto[];
}

export class RecreationFeeDto {
  @ApiProperty({
    description: 'Amount charged for the recreation resource',
    example: 15,
  })
  fee_amount: number;

  @ApiProperty({
    description: 'Start date for the fee applicability',
    example: '2024-06-01',
  })
  fee_start_date: Date;

  @ApiProperty({
    description: 'End date for the fee applicability',
    example: '2024-09-30',
  })
  fee_end_date: Date;

  @ApiProperty({
    description: 'Type of fee applicable represented by code (C, D, H, P, T)',
    example: 'C',
  })
  recreation_fee_code: string;

  @ApiProperty({
    description: 'Indicates if the fee applies on Monday',
    example: 'Y',
  })
  monday_ind: string;

  @ApiProperty({
    description: 'Indicates if the fee applies on Tuesday',
    example: 'Y',
  })
  tuesday_ind: string;

  @ApiProperty({
    description: 'Indicates if the fee applies on Wednesday',
    example: 'Y',
  })
  wednesday_ind: string;

  @ApiProperty({
    description: 'Indicates if the fee applies on Thursday',
    example: 'Y',
  })
  thursday_ind: string;

  @ApiProperty({
    description: 'Indicates if the fee applies on Friday',
    example: 'Y',
  })
  friday_ind: string;

  @ApiProperty({
    description: 'Indicates if the fee applies on Saturday',
    example: 'Y',
  })
  saturday_ind: string;

  @ApiProperty({
    description: 'Indicates if the fee applies on Sunday',
    example: 'Y',
  })
  sunday_ind: string;

  @ApiProperty({
    description: 'Whether this fee recurs yearly',
    example: false,
  })
  recurring_ind: boolean;

  @ApiProperty({
    description: 'Start month-day of recurring period (MM-DD format)',
    example: '06-01',
    required: false,
  })
  recurring_start_mmdd?: string;

  @ApiProperty({
    description: 'End month-day of recurring period (MM-DD format)',
    example: '08-31',
    required: false,
  })
  recurring_end_mmdd?: string;
}

export class RecreationStatusDto {
  @ApiProperty({
    description: 'Status code of the resource',
  })
  status_code: number;

  @ApiProperty({
    description: 'Additional status information',
    example: 'Temporary closure due to weather conditions',
    nullable: true,
  })
  comment: string;

  @ApiProperty({
    description: 'Detailed status description',
    example: 'The facility is currently closed to visitors',
  })
  description: string;
}

export class RecreationStructureDto {
  @ApiProperty({
    description: 'Indicates if the recreation resource has at least one toilet',
    example: false,
  })
  has_toilet: boolean;

  @ApiProperty({
    description: 'Indicates if the recreation resource has at least one table',
    example: false,
  })
  has_table: boolean;
}

export class RecreationResourceDistrictDto {
  @ApiProperty({
    description: 'Unique identifier for the recreation district',
    example: 'RDCK',
  })
  district_code: string;

  @ApiProperty({
    description: 'Name of the recreation district',
    example: 'Chilliwack',
  })
  description: string;
}

export class RecreationRiskRatingDto {
  @ApiProperty({
    description: 'Risk rating code',
    example: 'H',
  })
  risk_rating_code: string;

  @ApiProperty({
    description: 'Description of the risk rating',
    example: 'High',
  })
  description: string;
}

export class RecreationUserDaysDto {
  @ApiProperty({
    description: 'User days code',
    example: '0K',
  })
  recreation_user_days_code: string;

  @ApiProperty({
    description: 'Description of the user days code',
    example: '< 1000',
  })
  description: string;
}

export class RecreationResourceMaintenanceStandardDto {
  @ApiProperty({
    description: 'Unique identifier for the maintenance standard',
    example: 'M',
  })
  maintenance_standard_code: string;

  @ApiProperty({
    description: 'Description of the maintenance standard',
    example: 'Maintained',
  })
  description: string;
}

/**
 * Base class containing common fields/properties for recreation resources
 * @abstract
 */
export abstract class BaseRecreationResourceDto {
  @ApiProperty({
    description: 'Unique identifier of the Recreation Resource',
    example: 'rec-123-abc',
    format: 'uuid',
  })
  rec_resource_id: string;

  @ApiProperty({
    description: 'Official name of the Recreation Resource',
    example: 'Evergreen Valley Campground',
    minLength: 1,
    maxLength: 100,
  })
  name: string;

  @ApiProperty({
    description: 'Physical location of the Recreation Resource',
    example: '123 Forest Road, Mountain View, CA 94043',
  })
  closest_community: string;

  @ApiProperty({
    description: 'List of recreational activities available at this resource',
    type: [RecreationActivityDto],
  })
  recreation_activity: RecreationActivityDto[];

  @ApiProperty({
    description: 'Current operational status of the Recreation Resource',
    type: RecreationStatusDto,
  })
  recreation_status: RecreationStatusDto;

  @ApiProperty({
    description:
      'Code representing a specific feature associated with the recreation resource',
    example: 'IF',
  })
  rec_resource_type: string;

  @ApiProperty({
    description:
      'Code identifying the type of recreation resource (e.g. SIT for site, TRL for trail)',
    example: 'SIT',
    required: false,
    nullable: true,
  })
  rec_resource_type_code?: string | null;

  @ApiProperty({
    description: 'Code representing the user days for the recreation resource',
    example: '0K',
    type: RecreationUserDaysDto,
  })
  recreation_user_days_code?: RecreationUserDaysDto;
}

export class RecreationControlAccessDto {
  @ApiProperty({
    description: 'Recreation control access code',
    example: 'G',
    required: false,
  })
  recreation_control_access_code?: string;

  @ApiProperty({
    description: 'Recreation control access description',
    example: 'Gated',
    required: false,
  })
  description?: string;
}

/**
 * Complete DTO including spatial data - used for detailed resource retrieval
 */
export class RecreationResourceDetailDto extends BaseRecreationResourceDto {
  @ApiProperty({
    description: 'Timestamp of the most recent resource update',
    example: '2026-11-09T20:13:42.000Z',
    required: false,
    type: Date,
  })
  updated_at?: Date;

  @ApiProperty({
    description: 'Detailed description of the Recreation Resource',
    example: 'A scenic campground nestled in the heart of Evergreen Valley',
  })
  description?: string;

  @ApiProperty({
    description: 'Driving directions to the Recreation Resource',
    example: 'Take exit 123 off the highway and follow the signs',
  })
  driving_directions?: string;

  @ApiProperty({
    description: 'The maintenance standard code for the recreation resource',
    enum: RecreationResourceMaintenanceStandardCode,
    example: RecreationResourceMaintenanceStandardCode.U,
  })
  maintenance_standard?: RecreationResourceMaintenanceStandardDto;

  @ApiProperty({
    description:
      'Number of campsites available in the recreation site or trail',
    example: 15,
    minimum: 0,
  })
  campsite_count: number;

  @ApiProperty({
    description: 'List of access codes with their associated sub-access codes',
    type: [RecreationAccessCodeDto],
  })
  access_codes: RecreationAccessCodeDto[];

  @ApiProperty({
    description:
      'Structure-related facilities available at the recreation resource (e.g., toilets, tables)',
    type: RecreationStructureDto,
  })
  recreation_structure: RecreationStructureDto;

  @ApiProperty({
    description: 'GeoJSON geometry data for the rec resource in string format',
    type: [String],
    required: false,
    example: [
      '{"type":"MultiPolygon","coordinates":[[[[1361161.693,527454.011],[1361142.12,527451.215],[1361124.878,527449.351],[1361107.636,527447.021],[1361091.326,527449.351],[1361073.152,527452.613], ...]]]}',
    ],
  })
  spatial_feature_geometry?: string[];

  @ApiProperty({
    description:
      'GeoJSON geometry data for the point location for the rec resource in string format',
    type: String,
    required: false,
    example: ['{"type":"Point","coordinates":[1292239.7691,1133870.4011]}'],
  })
  site_point_geometry?: string;

  @ApiProperty({
    description: 'Recreation district',
    type: RecreationResourceDistrictDto,
    required: false,
  })
  recreation_district?: RecreationResourceDistrictDto;

  @ApiProperty({
    description: 'Date when the project was established',
    example: '2020-01-01',
    required: false,
    type: Date,
  })
  project_established_date?: Date;

  @ApiProperty({
    description: 'Date of the last recreation inspection for the resource',
    example: '2023-08-15',
    required: false,
    type: Date,
  })
  last_rec_inspection_date?: Date;

  @ApiProperty({
    description: 'Date of the last hazard tree assessment for the resource',
    example: '2023-08-15',
    required: false,
    type: Date,
  })
  last_hzrd_tree_assess_date?: Date;

  @ApiProperty({
    description: 'Recreation control access code',
    example: 'G',
    required: false,
  })
  recreation_control_access_code?: RecreationControlAccessDto;

  @ApiProperty({
    description: 'Risk rating for the recreation resource',
    type: RecreationRiskRatingDto,
    required: false,
  })
  risk_rating?: RecreationRiskRatingDto;

  @ApiProperty({
    description:
      'Indicates if the resource should be displayed on the public site',
    example: true,
    required: false,
  })
  display_on_public_site?: boolean;

  @ApiProperty({
    description:
      'Right-of-way width in metres for linear features (both lanes combined)',
    example: 6,
    required: false,
    nullable: true,
    type: Number,
  })
  right_of_way?: number | null;

  @ApiProperty({
    description:
      'Recreation resource status code (e.g., AR for Archived, HI for Issued)',
    example: 'OPN',
    type: String,
    nullable: true,
  })
  rec_status_code?: string | null;

  @ApiProperty({
    description: 'Description of the recreation resource status code',
    example: 'Issued',
    type: String,
    nullable: true,
  })
  rec_status_description?: string | null;

  @ApiProperty({
    description: 'Full descriptive name of the organization unit',
    example: 'Selkirk Natural Resource District',
    type: String,
    nullable: true,
  })
  natural_resource_org_unit_name?: string | null;

  @ApiProperty({
    description: 'Short code of the natural resource district org unit',
    example: 'DSE',
    type: String,
    nullable: true,
    required: false,
  })
  natural_resource_org_unit_code?: string | null;

  @ApiProperty({
    description:
      'Licensee display value resolved from the latest approved spatial submission org unit code',
    example: '000105202 00 District Manager South Island (DSI)',
    type: String,
    nullable: true,
    required: false,
  })
  licensee?: string | null;

  @ApiProperty({
    description: 'Public access status group label from ACT advisories',
    example: 'Open',
    required: false,
    nullable: true,
    type: String,
  })
  access_status_grouplabel?: string | null;
}

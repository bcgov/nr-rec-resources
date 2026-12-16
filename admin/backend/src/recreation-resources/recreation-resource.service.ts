import { getRecreationResourceSpatialFeatureGeometry } from '@prisma-generated-sql/getRecreationResourceSpatialFeatureGeometry';
import { getRecreationResourceSuggestions } from '@prisma-generated-sql/getRecreationResourceSuggestions';
import { PrismaService } from '@/prisma.service';
import { SncscStatusRequestService } from '@/sncsc/sncsc-status-request.service';
import {
  ExternalIntegration,
  trackedFetch,
} from '@shared/api/external-call/external-call.tracker';
import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  RecreationNaturalResourceDto,
  RecreationResourceDetailDto,
} from './dtos/recreation-resource-detail.dto';
import {
  ADMIN_SEARCH_PAGE_SIZE_VALUES,
  AdminSearchQueryDto,
} from './dtos/admin-search-query.dto';
import {
  AdminSearchResponseDto,
  AdminSearchResultRowDto,
} from './dtos/admin-search-response.dto';
import {
  SuggestionDto,
  SuggestionsResponseDto,
} from './dtos/suggestions-response.dto';
import { NextRecResourceIdDto } from './dtos/next-rec-resource-id.dto';
import {
  PendingMapFeatureRequestRowDto,
  PendingMapFeatureRequestsResponseDto,
} from './dtos/pending-map-feature-requests-response.dto';
import { UpdateRecreationResourceDto } from './dtos/update-recreation-resource.dto';
import { OPEN_STATUS } from './recreation-resource.constants';
import { RecreationResourceRepository } from './recreation-resource.repository';
import {
  formatRecreationResourceDetailResults,
  resolveRecreationResourceType,
} from './utils';

@Injectable()
export class RecreationResourceService {
  private readonly logger = new Logger(RecreationResourceService.name);
  private static readonly SUMMARY_CACHE_TTL_MS = 30_000;
  private static readonly SEARCH_CACHE_TTL_MS = 15_000;

  private readonly summaryCache = new Map<
    string,
    { expiresAt: number; value: RecreationResourceDetailDto }
  >();
  private readonly searchCache = new Map<
    string,
    { expiresAt: number; value: AdminSearchResponseDto }
  >();

  constructor(
    private readonly recreationResourceRepository: RecreationResourceRepository,
    private readonly prisma: PrismaService,
    @Optional()
    private readonly sncscStatusRequestService?: SncscStatusRequestService,
  ) {}

  private get forestClientBaseUrl(): string | null {
    const value = process.env.FOREST_CLIENT_API_URL?.trim();
    return value ? value.replace(/\/+$/, '') : null;
  }

  private get forestClientHeaders(): Record<string, string> | null {
    const apiKey = process.env.FOREST_CLIENT_API_KEY?.trim();
    if (!apiKey) {
      return null;
    }

    return {
      'X-API-KEY': apiKey,
      Accept: 'application/json',
    };
  }

  /**
   * Retrieves recreation resource suggestions based on a search term.
   * @param searchTerm - Alphanumeric search term (min 3 characters)
   * @param options - Optional flags (e.g. includeArchived for super-admins)
   * @returns SuggestionsResponseDto with total and data array
   */
  async getSuggestions(
    searchTerm: string,
    options?: { includeArchived?: boolean },
  ): Promise<SuggestionsResponseDto> {
    const normalizedSearchTerm = searchTerm.trim().toLowerCase();
    const { data } =
      await this.recreationResourceRepository.findSuggestions(
        normalizedSearchTerm,
      );

    const includeArchived = options?.includeArchived ?? false;
    const filteredData = includeArchived
      ? data
      : data.filter((item) => item.rec_status_code !== 'AR');

    const validSuggestions = filteredData.filter(this.isValidSuggestion).map(
      (item): SuggestionDto => ({
        name: item.name,
        rec_resource_id: item.rec_resource_id,
        recreation_resource_type: item.recreation_resource_type,
        recreation_resource_type_code: item.recreation_resource_type_code,
        district_description: item.district_description,
        display_on_public_site: item.display_on_public_site,
        closest_community: item.closest_community,
        rec_status_code: item.rec_status_code,
      }),
    );

    return {
      total: validSuggestions.length,
      suggestions: validSuggestions,
    };
  }

  async getNextRecResourceId(): Promise<NextRecResourceIdDto> {
    const rec_resource_id =
      await this.recreationResourceRepository.getNextRecResourceId();

    return { rec_resource_id };
  }

  async searchResources(
    query: AdminSearchQueryDto,
    options?: { includeArchived?: boolean },
  ): Promise<AdminSearchResponseDto> {
    const defaultPageSize = ADMIN_SEARCH_PAGE_SIZE_VALUES[0];
    const normalizedQuery = {
      ...query,
      page: query.page ?? 1,
      page_size: query.page_size ?? defaultPageSize,
      sort: query.sort ?? 'name:asc',
    };
    const includeArchived = options?.includeArchived ?? false;
    const searchCacheKey = JSON.stringify({
      query: normalizedQuery,
      includeArchived,
    });
    const cachedSearch = this.searchCache.get(searchCacheKey);
    if (cachedSearch && cachedSearch.expiresAt > Date.now()) {
      return cachedSearch.value;
    }

    const { total, data } =
      await this.recreationResourceRepository.searchResources(
        normalizedQuery,
        options,
      );

    const mappedRows = data.map(
      (resource): AdminSearchResultRowDto => ({
        rec_resource_id: resource.rec_resource_id,
        name: resource.name ?? '',
        recreation_resource_type:
          resource.recreation_resource_type_view_admin?.[0]?.description ?? '',
        recreation_resource_type_code:
          resource.recreation_resource_type_view_admin?.[0]
            ?.rec_resource_type_code ?? '',
        district_description:
          resource.recreation_district_code?.description ?? '',
        display_on_public_site: resource.display_on_public_site ?? false,
        closest_community: resource.closest_community ?? '',
        status:
          resource.recreation_status?.recreation_status_code?.description ??
          OPEN_STATUS.DESCRIPTION,
        status_code:
          resource.recreation_status?.status_code ?? OPEN_STATUS.STATUS_CODE,
        rec_status_code: resource.rec_status_code,
        rec_status_description: this.getRecStatusDescription(
          resource as {
            recreation_resource_status_code_rel?: {
              description?: string | null;
            } | null;
          },
        ),
        activities: this.getUniqueValues(
          resource.recreation_activity?.map(
            (activity) => activity.recreation_activity?.description ?? '',
          ) ?? [],
        ),
        access_types: this.getUniqueValues(
          resource.recreation_access?.map(
            (access) => access.recreation_access_code?.description ?? '',
          ) ?? [],
        ),
        fee_indicators: this.getFeeTypes(resource),
        established_date: resource.project_established_date
          ? resource.project_established_date.toISOString().slice(0, 10)
          : null,
        campsite_count: resource._count?.recreation_defined_campsite ?? 0,
        access_status_grouplabel:
          resource.act_advisories_flat?.[0]?.access_status_grouplabel ?? null,
        updated_at: resource.updated_at?.toISOString().slice(0, 10) ?? null,
      }),
    );

    const response = {
      data: mappedRows,
      total,
      page: normalizedQuery.page,
      page_size: normalizedQuery.page_size,
    };

    this.searchCache.set(searchCacheKey, {
      expiresAt: Date.now() + RecreationResourceService.SEARCH_CACHE_TTL_MS,
      value: response,
    });

    return response;
  }

  /**
   * Finds a recreation resource by its ID.
   * @param rec_resource_id - The resource ID
   * @returns The resource detail DTO or null if not found
   */
  async findOne(
    rec_resource_id: string,
  ): Promise<RecreationResourceDetailDto | null> {
    const resource =
      await this.recreationResourceRepository.findOneById(rec_resource_id);
    if (!resource) return null;

    const naturalresource: RecreationNaturalResourceDto | null =
      await this.prisma.natural_resource_org_unit.findUnique({
        where: { rec_resource_id },
        select: {
          org_unit_code: true,
          org_unit_name: true,
        },
      });

    // Fetch the spatial features
    const recResourceSpatialGeometryResult: getRecreationResourceSpatialFeatureGeometry.Result[] =
      await this.prisma.$queryRawTyped(
        getRecreationResourceSpatialFeatureGeometry(rec_resource_id),
      );

    const licensee = await this.resolveLicenseeForResource(rec_resource_id);

    return formatRecreationResourceDetailResults(
      resource,
      recResourceSpatialGeometryResult,
      naturalresource,
      licensee,
    );
  }

  async findOneSummary(
    rec_resource_id: string,
  ): Promise<RecreationResourceDetailDto | null> {
    const cachedSummary = this.summaryCache.get(rec_resource_id);
    if (cachedSummary && cachedSummary.expiresAt > Date.now()) {
      return cachedSummary.value;
    }

    const resource =
      await this.recreationResourceRepository.findSummaryById(rec_resource_id);
    if (!resource) return null;

    const naturalresource: RecreationNaturalResourceDto | null =
      await this.prisma.natural_resource_org_unit.findUnique({
        where: { rec_resource_id },
        select: {
          org_unit_code: true,
          org_unit_name: true,
        },
      });

    const resourceType = resolveRecreationResourceType(resource);

    const summary = {
      rec_resource_id: resource.rec_resource_id,
      name: resource.name ?? '',
      updated_at: resource.updated_at ?? undefined,
      closest_community: resource.closest_community ?? '',
      rec_resource_type: resourceType?.description ?? '',
      rec_resource_type_code: resourceType?.rec_resource_type_code ?? null,
      display_on_public_site: resource.display_on_public_site ?? undefined,
      recreation_status: {
        description:
          resource.recreation_status?.recreation_status_code?.description ??
          OPEN_STATUS.DESCRIPTION,
        comment: resource.recreation_status?.comment ?? '',
        status_code:
          resource.recreation_status?.status_code ?? OPEN_STATUS.STATUS_CODE,
      },
      recreation_district: resource.recreation_district_code
        ? {
            description: resource.recreation_district_code.description,
            district_code: resource.recreation_district_code.district_code,
          }
        : undefined,
      rec_status_code: resource.rec_status_code,
      rec_status_description:
        resource.recreation_resource_status_code_rel?.description ?? null,
      natural_resource_org_unit_name:
        naturalresource?.org_unit_name ?? undefined,
      natural_resource_org_unit_code:
        naturalresource?.org_unit_code ?? undefined,
      access_status_grouplabel:
        resource.act_advisories_flat?.[0]?.access_status_grouplabel,
    } as RecreationResourceDetailDto;

    this.summaryCache.set(rec_resource_id, {
      expiresAt: Date.now() + RecreationResourceService.SUMMARY_CACHE_TTL_MS,
      value: summary,
    });

    return summary;
  }

  private async resolveLicenseeForResource(
    rec_resource_id: string,
  ): Promise<string | null> {
    const latestApprovedSubmission =
      await this.prisma.recreation_spatial_submission.findFirst({
        where: {
          tenure_id: rec_resource_id,
          status: 'APP',
        },
        orderBy: [{ created_at: 'desc' }, { submission_date: 'desc' }],
        select: {
          org_unit_code: true,
        },
      });

    const orgUnitCode = await this.resolveOrgUnitAcronymForLicensee(
      rec_resource_id,
      latestApprovedSubmission?.org_unit_code,
    );
    if (!orgUnitCode) {
      return null;
    }

    const client = await this.fetchClientInfoByAcronym(orgUnitCode);
    if (!client) {
      return null;
    }

    return `${client.client_number} ${client.client_name}`.trim();
  }

  private async resolveOrgUnitAcronymForLicensee(
    rec_resource_id: string,
    rawOrgUnitCode: string | null | undefined,
  ): Promise<string | null> {
    const normalizedRawValue = rawOrgUnitCode?.trim();
    if (!normalizedRawValue) {
      return null;
    }

    // Some migrated submissions store org unit numbers; map those to acronym.
    if (/^\d+$/.test(normalizedRawValue)) {
      const orgUnit = await this.prisma.natural_resource_org_unit.findUnique({
        where: { rec_resource_id },
        select: { org_unit_code: true },
      });

      const mappedOrgUnitCode = orgUnit?.org_unit_code?.trim();
      return mappedOrgUnitCode ? mappedOrgUnitCode.toUpperCase() : null;
    }

    return normalizedRawValue.toUpperCase();
  }

  private async fetchClientInfoByAcronym(
    acronym: string,
  ): Promise<{ client_number: string; client_name: string } | null> {
    const baseUrl = this.forestClientBaseUrl;
    const headers = this.forestClientHeaders;
    if (!baseUrl || !headers) {
      return null;
    }

    const query = new URLSearchParams({ acronym });

    try {
      const response = await trackedFetch(
        `${baseUrl}/api/clients/findByAcronym?${query.toString()}`,
        { headers },
        {
          integration: ExternalIntegration.FOREST_CLIENT,
          operation: 'findClientByAcronym',
        },
      );

      if (!response.ok) {
        return null;
      }

      const bodyText = await response.text();
      const records: Array<{
        acronym?: string;
        clientName?: string;
        clientNumber?: string;
      }> = bodyText ? JSON.parse(bodyText) : [];

      const normalizedAcronym = acronym.trim().toUpperCase();
      const match = records.find(
        (record) =>
          record.acronym?.toUpperCase() === normalizedAcronym &&
          record.clientNumber?.trim() &&
          record.clientName?.trim(),
      );

      if (!match?.clientNumber || !match.clientName) {
        return null;
      }

      return {
        client_number: match.clientNumber,
        client_name: match.clientName,
      };
    } catch (error) {
      // http failures are already logged by trackedFetch, this covers bad json
      this.logger.warn(
        `Forest Client lookup for acronym ${acronym} failed, continuing without client info: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  /**
   * Updates a recreation resource by its ID.
   * Intelligently handles both direct fields and related table updates.
   * Uses partial update semantics - only provided fields are updated.
   *
   * Note: Prisma errors are automatically handled by the global AllExceptionsFilter
   * and converted to appropriate HTTP exceptions (404, 400, 500).
   *
   * @param rec_resource_id - The resource ID
   * @param updateData - The data to update (validated by class-validator decorators)
   * @returns The updated resource detail DTO
   */
  async update(
    rec_resource_id: string,
    updateData: UpdateRecreationResourceDto,
  ): Promise<RecreationResourceDetailDto> {
    // Perform the update - Prisma errors will be caught by global exception filter
    const updatedResource = await this.recreationResourceRepository.update(
      rec_resource_id,
      updateData,
    );

    // Fetch spatial features for the updated resource
    const recResourceSpatialGeometryResult: getRecreationResourceSpatialFeatureGeometry.Result[] =
      await this.prisma.$queryRawTyped(
        getRecreationResourceSpatialFeatureGeometry(rec_resource_id),
      );

    const result = formatRecreationResourceDetailResults(
      updatedResource,
      recResourceSpatialGeometryResult,
    );

    this.summaryCache.delete(rec_resource_id);
    this.searchCache.clear();

    return result;
  }

  /**
   * Updates a recreation resource status to AR by its ID.
   *
   * Note: Prisma errors are automatically handled by the global AllExceptionsFilter
   * and converted to appropriate HTTP exceptions (404, 400, 500).
   *
   * @param rec_resource_id - The resource ID
   */
  async archive(rec_resource_id: string): Promise<void> {
    const hasActiveSncscRequest =
      await this.recreationResourceRepository.hasActiveSncscRequestForRecResourceId(
        rec_resource_id,
      );

    if (hasActiveSncscRequest) {
      throw new BadRequestException(
        'Resource cannot be archived while there is an active SNCSC request.',
      );
    }

    // Perform the update - Prisma errors will be caught by global exception filter
    await this.prisma.recreation_resource.update({
      where: { rec_resource_id },
      data: {
        rec_status_code: 'AR',
        display_on_public_site: false,
      },
      // Avoid selecting all columns on update response in drifted DBs.
      select: { rec_resource_id: true },
    });

    // Keep cached reads fresh after writes.
    this.summaryCache.delete(rec_resource_id);
    this.searchCache.clear();
  }

  /**
   * Checks if a suggestion has required fields.
   */
  private isValidSuggestion(
    item: getRecreationResourceSuggestions.Result,
  ): item is getRecreationResourceSuggestions.Result & {
    rec_resource_id: string;
    name: string;
  } {
    return Boolean(item.rec_resource_id) && Boolean(item.name);
  }

  private getUniqueValues(values: string[]): string[] {
    return Array.from(
      new Set(values.map((value) => value.trim()).filter(Boolean)),
    ).sort((left, right) =>
      left.localeCompare(right, undefined, {
        numeric: true,
        sensitivity: 'base',
      }),
    );
  }

  private getFeeTypes(resource: {
    recreation_resource_reservation_info?: {
      reservation_website?: string | null;
      reservation_phone_number?: string | null;
      reservation_email?: string | null;
    } | null;
    recreation_fee?: Array<{ recreation_fee_code: string }>;
  }): string[] {
    const feeTypes: string[] = [];

    if (this.isReservable(resource.recreation_resource_reservation_info)) {
      feeTypes.push('Reservable');
    }

    if ((resource.recreation_fee?.length ?? 0) > 0) {
      feeTypes.push('Has fees');
    } else {
      feeTypes.push('No fees');
    }

    return feeTypes;
  }

  /**
   * A resource counts as reservable only when it actually has reservation
   * contact info. The row itself sticks around after staff flag a resource as
   * not reservable, so row existence alone isn't enough.
   */
  private isReservable(
    reservationInfo?: {
      reservation_website?: string | null;
      reservation_phone_number?: string | null;
      reservation_email?: string | null;
    } | null,
  ): boolean {
    if (!reservationInfo) {
      return false;
    }

    return Boolean(
      reservationInfo.reservation_website?.trim() ||
        reservationInfo.reservation_phone_number?.trim() ||
        reservationInfo.reservation_email?.trim(),
    );
  }

  private getRecStatusDescription(resource: {
    recreation_resource_status_code_rel?: {
      description?: string | null;
    } | null;
  }): string | null {
    return resource.recreation_resource_status_code_rel?.description ?? null;
  }

  private buildPendingMapFeatureRequestsResponse(
    rows: Array<{
      submission_id: string | null;
      application_guid: string | null;
      status_request_guid: string | null;
      rec_resource_id: string;
      name: string | null;
      district_description: string | null;
      recreation_district: string | null;
      natural_resource_district: string | null;
      recreation_type: string | null;
      purpose_code: string | null;
      amend_status_code: string;
      feature_count: number;
      requested_at: Date | null;
      geometry_types: string[];
      exhibit_a_url: string | null;
    }>,
  ): PendingMapFeatureRequestsResponseDto {
    const data: PendingMapFeatureRequestRowDto[] = rows.map((row) => {
      const dto: PendingMapFeatureRequestRowDto = {
        rec_resource_id: row.rec_resource_id,
        name: row.name,
        district_description: row.district_description,
        recreation_district: row.recreation_district,
        natural_resource_district: row.natural_resource_district,
        recreation_type: row.recreation_type,
        amend_status_code: row.amend_status_code,
        feature_count: row.feature_count,
        requested_at: row.requested_at?.toISOString() ?? null,
        geometry_types: row.geometry_types,
      };

      if (row.submission_id != null) {
        dto.submission_id = row.submission_id;
      }
      if (row.application_guid != null) {
        dto.application_guid = row.application_guid;
      }
      if (row.status_request_guid != null) {
        dto.status_request_guid = row.status_request_guid;
      }
      if (row.purpose_code != null) {
        dto.purpose_code = row.purpose_code;
      }
      if (row.exhibit_a_url != null) {
        dto.exhibit_a_url = row.exhibit_a_url;
      }
      if (row.exhibit_a_url != null && row.application_guid != null) {
        dto.adjudication_report = `/api/recreation-resources/pending-requests/${row.application_guid}/adjudication-report`;
      }

      return dto;
    });

    return {
      data,
      total: data.length,
    };
  }

  async getPendingMapFeatureRequests(): Promise<PendingMapFeatureRequestsResponseDto> {
    const rows =
      await this.recreationResourceRepository.findPendingMapFeatureRequests();

    return this.buildPendingMapFeatureRequestsResponse(rows);
  }

  async getMapFeatureRequestsByRecResourceId(
    rec_resource_id: string,
  ): Promise<PendingMapFeatureRequestsResponseDto> {
    const rows =
      await this.recreationResourceRepository.findMapFeatureRequestsByRecResourceId(
        rec_resource_id,
      );

    return this.buildPendingMapFeatureRequestsResponse(rows);
  }

  async getPendingRequestAdjudicationReport(
    applicationGuid: string,
  ): Promise<{ contentType: string; content: Buffer }> {
    const submission =
      await this.prisma.recreation_spatial_submission.findUnique({
        where: { application_guid: applicationGuid },
        select: {
          adjudication_report_document_uri: true,
        },
      });

    if (!submission) {
      throw new NotFoundException(
        `Spatial submission not found for application_guid: ${applicationGuid}`,
      );
    }

    const uri = submission.adjudication_report_document_uri?.trim();
    if (!uri) {
      throw new NotFoundException(
        `No adjudication report found for application_guid: ${applicationGuid}`,
      );
    }

    if (!this.sncscStatusRequestService) {
      throw new InternalServerErrorException(
        'SNCSC status request service is not available.',
      );
    }

    return this.sncscStatusRequestService.fetchAdjudicationReportContent(uri);
  }
}

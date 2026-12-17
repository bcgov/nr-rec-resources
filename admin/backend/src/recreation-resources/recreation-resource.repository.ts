import { getRecreationResourceSuggestions } from '@prisma-generated-sql/getRecreationResourceSuggestions';
import { PrismaService } from '@/prisma.service';
import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@generated/prisma';
import { UpdateRecreationResourceDto } from './dtos/update-recreation-resource.dto';
import {
  ADMIN_SEARCH_PAGE_SIZE_VALUES,
  AdminSearchQueryDto,
  AdminSearchSort,
} from './dtos/admin-search-query.dto';
import {
  buildDerivedSortCountQuery,
  buildDerivedSortIdsQuery,
  buildDerivedSortQueryParts,
  buildSearchWhereSql,
  RAW_SQL_SORTS,
  SORT_FIELD_MAP,
} from './queries/recreation-resource-search.queries';
import {
  adminSearchSelect,
  recreationResourceSelect,
  recreationResourceSummarySelect,
  withActiveAdvisories,
} from './recreation-resource.select';
import {
  AdminSearchRecreationResourceGetPayload,
  RecreationResourceGetPayload,
  RecreationResourceSummaryGetPayload,
} from './recreation-resource.types';
import { syncManyToManyComposite } from './utils/syncManyToManyUtils';
import { upsert } from './utils/upsertUtils';

/**
 * Repository for querying recreation resource data.
 */
@Injectable()
export class RecreationResourceRepository {
  private readonly logger = new Logger(RecreationResourceRepository.name);
  private hasRecreationUserDaysCodeColumn: boolean | null = null;
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Finds recreation resource suggestions matching the search term.
   * Uses a type-safe raw SQL query via Prisma's typedSql feature.
   *
   * @param searchTerm - Alphanumeric search term (min 3 characters)
   * @returns Object containing total count and array of matching resources
   */
  async findSuggestions(searchTerm: string): Promise<{
    total: number;
    data: getRecreationResourceSuggestions.Result[];
  }> {
    const data = await this.prisma.$queryRawTyped(
      getRecreationResourceSuggestions(searchTerm),
    );
    return { total: data.length, data };
  }

  async getNextRecResourceId(): Promise<string> {
    const result = await this.prisma.$queryRaw<
      Array<{ max_id: number | null }>
    >`
      SELECT COALESCE(MAX((substring(rec_resource_id FROM '^REC([0-9]+)$'))::int), 0) AS max_id
      FROM rst.recreation_resource
      WHERE rec_resource_id ~ '^REC[0-9]+$'
    `;

    const nextId = Number(result[0]?.max_id ?? 0) + 1;
    return `REC${String(nextId).padStart(6, '0')}`;
  }

  async searchResources(
    query: AdminSearchQueryDto,
    options?: { includeArchived?: boolean },
  ): Promise<{
    total: number;
    data: AdminSearchRecreationResourceGetPayload[];
  }> {
    const page = query.page ?? 1;
    const pageSize = query.page_size ?? ADMIN_SEARCH_PAGE_SIZE_VALUES[0];
    const sort = query.sort ?? 'name:asc';
    const includeArchived = options?.includeArchived ?? false;

    if (RAW_SQL_SORTS.has(sort) || query.public_access_status?.length) {
      return this.searchResourcesWithDerivedSort(
        query,
        page,
        pageSize,
        sort,
        includeArchived,
      );
    }

    const where = this.buildSearchWhere(query, includeArchived);

    const [total, data] = await this.prisma.$transaction([
      this.prisma.recreation_resource.count({ where }),
      this.prisma.recreation_resource.findMany({
        where,
        select: withActiveAdvisories(adminSearchSelect),
        orderBy: SORT_FIELD_MAP[sort],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return { total, data };
  }

  private async searchResourcesWithDerivedSort(
    query: AdminSearchQueryDto,
    page: number,
    pageSize: number,
    sort: AdminSearchSort,
    includeArchived = false,
  ): Promise<{
    total: number;
    data: AdminSearchRecreationResourceGetPayload[];
  }> {
    const whereSql = buildSearchWhereSql(query, includeArchived);
    const { joinsSql, orderBySql } = buildDerivedSortQueryParts(sort);
    const offset = (page - 1) * pageSize;

    const [totalRows, idRows] = await Promise.all([
      this.prisma.$queryRaw<Array<{ total: bigint }>>(
        buildDerivedSortCountQuery(whereSql),
      ),
      this.prisma.$queryRaw<Array<{ rec_resource_id: string }>>(
        buildDerivedSortIdsQuery({
          whereSql,
          joinsSql,
          orderBySql,
          pageSize,
          offset,
        }),
      ),
    ]);
    const total = Number(totalRows[0]?.total ?? 0n);

    const ids = idRows.map((row) => row.rec_resource_id);
    if (ids.length === 0) {
      return { total, data: [] };
    }

    const data = await this.prisma.recreation_resource.findMany({
      where: {
        rec_resource_id: {
          in: ids,
        },
      },
      select: withActiveAdvisories(adminSearchSelect),
    });

    const dataById = new Map(
      data.map((resource) => [resource.rec_resource_id, resource] as const),
    );

    return {
      total,
      data: ids
        .map((id) => dataById.get(id))
        .filter(
          (resource): resource is AdminSearchRecreationResourceGetPayload =>
            resource !== undefined,
        ),
    };
  }

  /**
   * Finds a recreation resource by its ID.
   * @param rec_resource_id - The resource ID
   * @returns The resource detail or null if not found
   */
  async findOneById(
    rec_resource_id: string,
  ): Promise<RecreationResourceGetPayload | null> {
    return this.findResourceByIdWithUserDaysFallback(rec_resource_id);
  }

  async findSummaryById(
    rec_resource_id: string,
  ): Promise<RecreationResourceSummaryGetPayload | null> {
    return await this.prisma.recreation_resource.findUnique({
      where: { rec_resource_id },
      select: withActiveAdvisories(recreationResourceSummarySelect),
    });
  }

  private async findResourceByIdWithUserDaysFallback(
    rec_resource_id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<RecreationResourceGetPayload | null> {
    const client = tx ?? this.prisma;
    const fullSelect = withActiveAdvisories(recreationResourceSelect);
    const select = fullSelect as Record<string, unknown>;
    const {
      recreation_user_days_code_rel: _recreation_user_days_code_rel,
      ...selectWithoutUserDays
    } = select;

    const includeUserDaysRelation =
      await this.supportsRecreationUserDaysCodeColumn();

    if (!includeUserDaysRelation) {
      return await client.recreation_resource.findUnique({
        where: { rec_resource_id },
        select: selectWithoutUserDays as typeof recreationResourceSelect,
      });
    }

    try {
      return await client.recreation_resource.findUnique({
        where: { rec_resource_id },
        select: fullSelect,
      });
    } catch (error) {
      if (!this.isMissingColumnError(error, 'recreation_user_days_code')) {
        throw error;
      }

      this.logger.warn(
        `Database is missing recreation_user_days_code for resource ${rec_resource_id}; retrying without the user-days relation.`,
      );

      this.hasRecreationUserDaysCodeColumn = false;

      return await client.recreation_resource.findUnique({
        where: { rec_resource_id },
        select: selectWithoutUserDays as typeof recreationResourceSelect,
      });
    }
  }

  private async supportsRecreationUserDaysCodeColumn(): Promise<boolean> {
    if (this.hasRecreationUserDaysCodeColumn != null) {
      return this.hasRecreationUserDaysCodeColumn;
    }

    const rows = await this.prisma.$queryRaw<Array<{ exists: boolean }>>`
      SELECT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'rst'
          AND table_name = 'recreation_resource'
          AND column_name = 'recreation_user_days_code'
      ) AS exists
    `;

    this.hasRecreationUserDaysCodeColumn = Boolean(rows[0]?.exists);
    return this.hasRecreationUserDaysCodeColumn;
  }

  private isMissingColumnError(error: unknown, columnName: string): boolean {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : '';

    return (
      message.includes(`column \`${columnName}\``) ||
      message.includes(`column "${columnName}"`) ||
      message.includes(`Column \`${columnName}\``) ||
      message.includes(`Column "${columnName}"`) ||
      (message.includes('does not exist in the current database') &&
        message.includes(`recreation_resource.${columnName}`))
    );
  }

  private parseIntegerCodes(values?: string[]): number[] {
    return (
      values
        ?.map((value) => Number.parseInt(value, 10))
        .filter((value): value is number => Number.isInteger(value)) ?? []
    );
  }

  private parseBooleanFlags(values?: string[]): boolean[] {
    return (
      values
        ?.flatMap((value) => {
          if (value === 'true') {
            return [true];
          }
          if (value === 'false') {
            return [false];
          }
          return [];
        })
        // Deduplicate so "both" doesn't inflate the IN list.
        .filter((value, index, entries) => entries.indexOf(value) === index) ??
      []
    );
  }

  private buildSearchTextWhere(
    searchTerm?: string,
  ): Prisma.recreation_resourceWhereInput | null {
    const trimmedQuery = searchTerm?.trim();
    if (!trimmedQuery) {
      return null;
    }

    // Replace one or more spaces with the Postgres ILIKE wildcard '%'
    // "Nice Lake" becomes "Nice%Lake"
    const wildcardQuery = trimmedQuery.replace(/\s+/g, '%');

    return {
      OR: [
        {
          name: {
            contains: wildcardQuery,
            mode: 'insensitive',
          },
        },
        {
          rec_resource_id: {
            contains: trimmedQuery,
            mode: 'insensitive',
          },
        },
        {
          closest_community: {
            contains: trimmedQuery,
            mode: 'insensitive',
          },
        },
      ],
    };
  }

  private buildActivitiesWhere(
    activities?: string[],
  ): Prisma.recreation_resourceWhereInput | null {
    const activityCodes = this.parseIntegerCodes(activities);
    if (!activityCodes.length) {
      return null;
    }

    return {
      recreation_activity: {
        some: {
          recreation_activity_code: {
            in: activityCodes,
          },
        },
      },
    };
  }

  private buildStatusWhere(
    statuses?: string[],
  ): Prisma.recreation_resourceWhereInput | null {
    const statusCodes = this.parseIntegerCodes(statuses);
    if (!statusCodes.length) {
      return null;
    }

    return {
      recreation_status: {
        status_code: {
          in: statusCodes,
        },
      },
    };
  }

  private buildClosestCommunityWhere(
    communities?: string[],
  ): Prisma.recreation_resourceWhereInput | null {
    if (!communities || communities.length === 0) {
      return null;
    }

    return {
      closest_community: {
        in: communities.map((c) => c.toLowerCase()),
        mode: 'insensitive',
      },
    };
  }

  private buildEstablishmentDateWhere(
    query: AdminSearchQueryDto,
  ): Prisma.recreation_resourceWhereInput | null {
    if (!query.establishment_date_from && !query.establishment_date_to) {
      return null;
    }

    return {
      project_established_date: {
        gte: query.establishment_date_from
          ? new Date(query.establishment_date_from)
          : undefined,
        lte: query.establishment_date_to
          ? new Date(query.establishment_date_to)
          : undefined,
      },
    };
  }

  private buildEstablishedWhere(
    established?: string,
  ): Prisma.recreation_resourceWhereInput | null {
    if (!established) {
      return null;
    }

    if (established === 'yes') {
      return {
        project_established_date: {
          not: {
            equals: null,
          },
        },
      };
    }
    if (established === 'no') {
      return {
        project_established_date: {
          equals: null,
        },
      };
    }

    return null;
  }

  private buildSearchWhere(
    query: AdminSearchQueryDto,
    includeArchived = false,
  ): Prisma.recreation_resourceWhereInput {
    const websiteVisibilityFlags = this.parseBooleanFlags(
      query.display_on_public_site,
    );
    const shouldFilterByWebsiteVisibility = websiteVisibilityFlags.length === 1;

    const and = [
      this.buildSearchTextWhere(query.q),
      query.type?.length
        ? {
            recreation_resource_type_view_admin: {
              some: {
                rec_resource_type_code: {
                  in: query.type,
                },
              },
            },
          }
        : null,
      query.district?.length
        ? {
            district_code: {
              in: query.district,
            },
          }
        : null,
      this.buildActivitiesWhere(query.activities),
      query.access?.length
        ? {
            recreation_access: {
              some: {
                access_code: {
                  in: query.access,
                },
              },
            },
          }
        : null,
      this.buildClosestCommunityWhere(query.closestCommunity),
      this.buildStatusWhere(query.status),
      this.buildEstablishmentDateWhere(query),
      this.buildEstablishedWhere(query.established),
      shouldFilterByWebsiteVisibility
        ? {
            display_on_public_site: websiteVisibilityFlags[0],
          }
        : null,
      // If an explicit rec_status filter is provided, apply it directly.
      // Otherwise, exclude archived resources unless super-admin explicitly includes them.
      query.rec_status?.length
        ? { rec_status_code: { in: query.rec_status } }
        : !includeArchived
          ? {
              OR: [
                { rec_status_code: null },
                { rec_status_code: { not: 'AR' } },
              ],
            }
          : null,
    ].filter(
      (condition): condition is Prisma.recreation_resourceWhereInput =>
        condition !== null,
    );

    return and.length > 0 ? { AND: and } : {};
  }

  /**
   * Updates a recreation resource by its ID.
   * Handles both direct fields and related table updates intelligently.
   * Only updates fields that are provided (partial update semantics).
   * @param rec_resource_id - The resource ID
   * @param updateData - The partial data to update
   * @returns The updated resource detail
   * @throws Prisma.PrismaClientKnownRequestError - P2025 if record not found, P2002 for unique constraint, P2003 for FK constraint
   * @throws Prisma.PrismaClientValidationError - for invalid data
   */
  async update(
    rec_resource_id: string,
    updateData: UpdateRecreationResourceDto,
  ): Promise<RecreationResourceGetPayload> {
    try {
      // Use transaction to ensure data consistency
      const result = await this.prisma.$transaction(async (tx) => {
        const {
          access_codes: accessCodes,
          control_access_code,
          driving_directions,
          status_code,
          site_description,
          ...directFields
        } = updateData;

        if (status_code !== undefined) {
          await upsert({
            tx,
            tableName: 'recreation_status',
            where: { rec_resource_id },
            createData: {
              rec_resource_id,
              status_code,
              // Comment field required for creation
              comment: `${status_code === 1 ? 'Open' : 'Closed'} status`,
            },
            updateData: { status_code },
          });
        }

        // Build update data for main resource - only include provided fields
        const mainResourceUpdateData: Record<string, any> = {};

        // Add direct fields if provided
        Object.entries(directFields).forEach(([key, value]) => {
          if (value !== undefined) {
            mainResourceUpdateData[key] = value;
          }
        });

        // Handle control_access_code if provided
        if (control_access_code !== undefined) {
          mainResourceUpdateData.control_access_code =
            control_access_code || null;
        }

        // Only update main resource if there are fields to update
        if (Object.keys(mainResourceUpdateData).length > 0) {
          await tx.recreation_resource.update({
            where: { rec_resource_id },
            data: mainResourceUpdateData as Prisma.recreation_resourceUpdateInput,
            // Avoid selecting all columns on update response in drifted DBs.
            select: { rec_resource_id: true },
          });
        }

        // Handle recreation_access updates if accessCodes is provided
        if (accessCodes) {
          const newAccessKeys = accessCodes.flatMap(
            ({ access_code, sub_access_codes }) =>
              (sub_access_codes?.length ? sub_access_codes : [null]).map(
                (sub_access_code) => ({ access_code, sub_access_code }),
              ),
          );

          await syncManyToManyComposite({
            tx,
            tableName: 'recreation_access',
            where: { rec_resource_id },
            newKeys: newAccessKeys,
            createData: (key) => ({ rec_resource_id, ...key }),
          });
        }

        if (site_description !== undefined) {
          await upsert({
            tx,
            tableName: 'recreation_site_description',
            where: { rec_resource_id },
            createData: { rec_resource_id, description: site_description },
            updateData: { description: site_description },
          });
        }

        if (driving_directions !== undefined) {
          await upsert({
            tx,
            tableName: 'recreation_driving_direction',
            where: { rec_resource_id },
            createData: { rec_resource_id, description: driving_directions },
            updateData: { description: driving_directions },
          });
        }

        // Fetch the complete updated resource
        const updatedResource = await this.findResourceByIdWithUserDaysFallback(
          rec_resource_id,
          tx,
        );

        if (!updatedResource) {
          throw new Error('Resource not found after update');
        }

        return updatedResource;
      });

      return result;
    } catch (error) {
      // Log the error for debugging
      this.logger.error(
        `Failed to update recreation resource ${rec_resource_id}`,
        error instanceof Error ? error.stack : String(error),
      );

      throw error;
    }
  }

  private async findMapFeatureRequests(whereClause: Prisma.Sql): Promise<
    Array<{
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
    }>
  > {
    const rows = await this.prisma.$queryRaw<
      Array<{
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
        feature_count: bigint;
        requested_at: Date | null;
        geometry_types: string[];
        exhibit_a_url: string | null;
      }>
    >(Prisma.sql`
      SELECT
        rss.submission_id,
        rss.application_guid::text AS application_guid,
        rss.status_request_guid::text AS status_request_guid,
        rss.tenure_id AS rec_resource_id,
        rr.name,
        rdc.description AS district_description,
        rdc.description AS recreation_district,
        nru.org_unit_name AS natural_resource_district,
        STRING_AGG(DISTINCT rrtva.description, ', ')
          FILTER (WHERE rrtva.description IS NOT NULL) AS recreation_type,
        rss.purpose_code,
        rss.status AS amend_status_code,
        COALESCE(COUNT(DISTINCT rssmf.rssmf_skey), 0)::bigint AS feature_count,
        COALESCE(rss.created_at, rss.submission_date::timestamp) AS requested_at,
        COALESCE(
          ARRAY_AGG(
            DISTINCT CASE
              WHEN rmfg.geometry_type_code = 'P' THEN 'Polygon'
              WHEN rmfg.geometry_type_code = 'L' THEN 'LineString'
              WHEN rmfg.geometry_type_code IS NULL THEN NULL
              ELSE rmfg.geometry_type_code
            END
          ) FILTER (
            WHERE rmfg.geometry_type_code IS NOT NULL
          ),
          ARRAY[]::text[]
        ) AS geometry_types,
        MAX(rss.adjudication_report_document_uri) AS exhibit_a_url
      FROM rst.recreation_spatial_submission rss
      LEFT JOIN rst.recreation_spatial_submission_map_feature rssmf
        ON rssmf.application_guid = rss.application_guid
      LEFT JOIN rst.recreation_map_feature rmf
        ON rmf.rmf_skey = rssmf.rmf_skey
      LEFT JOIN rst.recreation_map_feature_geom rmfg
        ON rmfg.rmf_skey = rmf.rmf_skey
      LEFT JOIN rst.recreation_resource rr
        ON rr.rec_resource_id = rss.tenure_id
      LEFT JOIN rst.recreation_district_code rdc
        ON rdc.district_code = rr.district_code
      LEFT JOIN rst.natural_resource_org_unit nru
        ON nru.rec_resource_id = rss.tenure_id
      LEFT JOIN rst.recreation_resource_type_view_admin rrtva
        ON rrtva.rec_resource_id = rss.tenure_id
      WHERE ${whereClause}
      GROUP BY
        rss.submission_id,
        rss.application_guid,
        rss.status_request_guid,
        rss.tenure_id,
        rr.name,
        rdc.description,
        nru.org_unit_name,
        rss.status,
        rss.created_at,
        rss.submission_date
      ORDER BY COALESCE(rss.created_at, rss.submission_date::timestamp) DESC NULLS LAST, rss.tenure_id ASC
    `);

    return rows.map((row) => ({
      ...row,
      feature_count: Number(row.feature_count),
    }));
  }

  async findPendingMapFeatureRequests(): Promise<
    Array<{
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
    }>
  > {
    return this.findMapFeatureRequests(
      Prisma.sql`rss.status = 'PND' AND rss.tenure_id IS NOT NULL`,
    );
  }

  async findMapFeatureRequestsByRecResourceId(rec_resource_id: string): Promise<
    Array<{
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
    }>
  > {
    return this.findMapFeatureRequests(
      Prisma.sql`rss.tenure_id = ${rec_resource_id} AND rss.status IS DISTINCT FROM 'FAI'`,
    );
  }

  async hasActiveSncscRequestForRecResourceId(
    rec_resource_id: string,
  ): Promise<boolean> {
    const rows = await this.prisma.$queryRaw<
      Array<{ exists: boolean }>
    >(Prisma.sql`
      SELECT EXISTS (
        SELECT 1
        FROM rst.recreation_spatial_submission rss
        WHERE rss.tenure_id = ${rec_resource_id}
          AND rss.status IS NOT NULL
          AND rss.status NOT IN ('APP', 'REJ', 'FAI')
      ) AS exists
    `);

    return Boolean(rows[0]?.exists);
  }
}

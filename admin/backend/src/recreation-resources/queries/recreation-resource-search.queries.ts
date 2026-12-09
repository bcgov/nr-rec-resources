import { Prisma } from '@generated/prisma';
import {
  AdminSearchQueryDto,
  AdminSearchSort,
} from '../dtos/admin-search-query.dto';
import { OPEN_STATUS } from '../recreation-resource.constants';

const ADVISORY_ORDER_SQL = Prisma.sql`
  af.listing_rank DESC,
  af.urgency_sequence DESC,
  af.access_status_precedence ASC,
  af.updated_date DESC,
  af.advisory_date DESC,
  af.event_type_precedence ASC
`;

// same rule as activeAdvisoryWhere: published, not expired, already in effect
const ACTIVE_ADVISORY_SQL = Prisma.sql`
  af.published_at IS NOT NULL
  AND (af.expiry_date IS NULL OR af.expiry_date > now())
  AND (af.effective_date IS NULL OR af.effective_date <= now())
`;

export const SORT_FIELD_MAP: Record<
  AdminSearchSort,
  Prisma.recreation_resourceOrderByWithRelationInput
> = {
  'name:asc': { name: 'asc' },
  'name:desc': { name: 'desc' },
  'rec_resource_id:asc': { rec_resource_id: 'asc' },
  'rec_resource_id:desc': { rec_resource_id: 'desc' },
  'established_date:asc': { project_established_date: 'asc' },
  'established_date:desc': { project_established_date: 'desc' },
  'community:asc': { closest_community: 'asc' },
  'community:desc': { closest_community: 'desc' },
  'campsites:asc': {
    recreation_defined_campsite: {
      _count: 'asc',
    },
  },
  'campsites:desc': {
    recreation_defined_campsite: {
      _count: 'desc',
    },
  },
  'district:asc': {
    recreation_district_code: {
      description: 'asc',
    },
  },
  'district:desc': {
    recreation_district_code: {
      description: 'desc',
    },
  },
  'status:asc': { name: 'asc' },
  'status:desc': { name: 'desc' },
  'type:asc': { name: 'asc' },
  'type:desc': { name: 'desc' },
  'activities:asc': { name: 'asc' },
  'activities:desc': { name: 'desc' },
  'access:asc': { name: 'asc' },
  'access:desc': { name: 'desc' },
  'fee:asc': { name: 'asc' },
  'fee:desc': { name: 'desc' },
  'display_on_public_site:asc': { display_on_public_site: 'asc' },
  'display_on_public_site:desc': { display_on_public_site: 'desc' },
  'file_status:asc': { rec_status_code: 'asc' },
  'file_status:desc': { rec_status_code: 'desc' },
  'public_access_status:asc': { name: 'asc' },
  'public_access_status:desc': { name: 'desc' },
  'updated_at:asc': { updated_at: 'asc' },
  'updated_at:desc': { updated_at: 'desc' },
};

// These sorts depend on aggregated related data, so they use the raw SQL path
// instead of Prisma's standard orderBy support.
export const RAW_SQL_SORTS = new Set<AdminSearchSort>([
  'status:asc',
  'status:desc',
  'type:asc',
  'type:desc',
  'activities:asc',
  'activities:desc',
  'access:asc',
  'access:desc',
  'fee:asc',
  'fee:desc',
  'public_access_status:asc',
  'public_access_status:desc',
]);

type DerivedSortField =
  | 'name'
  | 'rec_resource_id'
  | 'established_date'
  | 'community'
  | 'campsites'
  | 'district'
  | 'display_on_public_site'
  | 'status'
  | 'type'
  | 'activities'
  | 'access'
  | 'fee'
  | 'public_access_status'
  | 'updated_at';

type DerivedSortQueryParts = {
  joinsSql: Prisma.Sql;
  orderBySql: Prisma.Sql;
};

function parseIntegerCodes(values?: string[]): number[] {
  return (
    values
      ?.map((value) => Number.parseInt(value, 10))
      .filter((value): value is number => Number.isInteger(value)) ?? []
  );
}

function parseBooleanFlags(values?: string[]): boolean[] {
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
      .filter((value, index, entries) => entries.indexOf(value) === index) ?? []
  );
}

function buildSearchTextCondition(searchTerm?: string): Prisma.Sql | null {
  const trimmedQuery = searchTerm?.trim();
  if (!trimmedQuery) {
    return null;
  }

  const wildcard = `%${trimmedQuery}%`;
  return Prisma.sql`
    (
      rr.name ILIKE ${wildcard}
      OR rr.rec_resource_id ILIKE ${wildcard}
      OR rr.closest_community ILIKE ${wildcard}
    )
  `;
}

function buildDateCondition(
  value: string | undefined,
  operator: '>=' | '<=',
): Prisma.Sql | null {
  if (!value) {
    return null;
  }

  return Prisma.sql`rr.project_established_date ${Prisma.raw(operator)} ${new Date(value)}`;
}

function buildEstablishedCondition(
  value: string | undefined,
): Prisma.Sql | null {
  if (!value) {
    return null;
  }

  if (value === 'yes') {
    return Prisma.sql`rr.project_established_date IS NOT NULL`;
  } else if (value === 'no') {
    return Prisma.sql`rr.project_established_date IS NULL`;
  }

  return null;
}

function buildMultiValueExistsCondition({
  values,
  table,
  alias,
  column,
}: {
  values?: Array<string | number>;
  table: string;
  alias: string;
  column: string;
}): Prisma.Sql | null {
  if (!values?.length) {
    return null;
  }

  return Prisma.sql`
    EXISTS (
      SELECT 1
      FROM ${Prisma.raw(table)} ${Prisma.raw(alias)}
      WHERE ${Prisma.raw(alias)}.rec_resource_id = rr.rec_resource_id
        AND ${Prisma.raw(alias)}.${Prisma.raw(column)} IN (${Prisma.join(values)})
    )
  `;
}

export function buildSearchWhereSql(
  query: AdminSearchQueryDto,
  includeArchived = false,
): Prisma.Sql {
  const websiteVisibilityFlags = parseBooleanFlags(
    query.display_on_public_site,
  );
  const shouldFilterByWebsiteVisibility = websiteVisibilityFlags.length === 1;

  const conditions = [
    buildSearchTextCondition(query.q),
    buildMultiValueExistsCondition({
      values: query.type,
      table: 'rst.recreation_resource_type_view_admin',
      alias: 'rrtva',
      column: 'rec_resource_type_code',
    }),
    query.district?.length
      ? Prisma.sql`rr.district_code IN (${Prisma.join(query.district)})`
      : null,
    buildMultiValueExistsCondition({
      values: parseIntegerCodes(query.activities),
      table: 'rst.recreation_activity',
      alias: 'ra',
      column: 'recreation_activity_code',
    }),
    buildMultiValueExistsCondition({
      values: query.access,
      table: 'rst.recreation_access',
      alias: 'ra',
      column: 'access_code',
    }),
    buildMultiValueExistsCondition({
      values: parseIntegerCodes(query.status),
      table: 'rst.recreation_status',
      alias: 'rs',
      column: 'status_code',
    }),
    query.closestCommunity?.length
      ? Prisma.sql`UPPER(rr.closest_community) IN (${Prisma.join(query.closestCommunity.map((v) => v.toUpperCase()))})`
      : null,
    buildDateCondition(query.establishment_date_from, '>='),
    buildDateCondition(query.establishment_date_to, '<='),
    buildEstablishedCondition(query.established),
    shouldFilterByWebsiteVisibility
      ? Prisma.sql`rr.display_on_public_site = ${websiteVisibilityFlags[0]}`
      : null,
    query.public_access_status?.length
      ? Prisma.sql`
        COALESCE(
          (
            SELECT af.access_status_grouplabel
            FROM rst.act_advisories_flat af
            WHERE af.rec_resource_id = rr.rec_resource_id
              AND ${ACTIVE_ADVISORY_SQL}
            ORDER BY ${ADVISORY_ORDER_SQL}
            LIMIT 1
          ),
          'Open'
        ) IN (${Prisma.join(query.public_access_status)})
      `
      : null,
    // If an explicit rec_status filter is provided, apply it directly.
    // Otherwise, exclude archived resources unless the caller explicitly includes them (super-admin).
    query.rec_status?.length
      ? Prisma.sql`rr.rec_status_code IN (${Prisma.join(query.rec_status)})`
      : !includeArchived
        ? Prisma.sql`(rr.rec_status_code IS DISTINCT FROM 'AR')`
        : null,
  ].filter((condition): condition is Prisma.Sql => condition !== null);

  if (conditions.length === 0) {
    return Prisma.empty;
  }

  return Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`;
}

export function buildDerivedSortQueryParts(
  sort: AdminSearchSort,
): DerivedSortQueryParts {
  const [field, direction] = sort.split(':') as [
    DerivedSortField,
    'asc' | 'desc',
  ];
  const directionSql = direction === 'asc' ? Prisma.sql`ASC` : Prisma.sql`DESC`;

  switch (field) {
    case 'name':
      return {
        joinsSql: Prisma.empty,
        orderBySql: Prisma.sql`rr.name ${directionSql}`,
      };
    case 'rec_resource_id':
      return {
        joinsSql: Prisma.empty,
        orderBySql: Prisma.sql`rr.rec_resource_id ${directionSql}`,
      };
    case 'established_date':
      return {
        joinsSql: Prisma.empty,
        orderBySql: Prisma.sql`rr.project_established_date ${directionSql}`,
      };
    case 'community':
      return {
        joinsSql: Prisma.empty,
        orderBySql: Prisma.sql`rr.closest_community ${directionSql}`,
      };
    case 'display_on_public_site':
      return {
        joinsSql: Prisma.empty,
        orderBySql: Prisma.sql`rr.display_on_public_site ${directionSql}`,
      };
    case 'campsites':
      return {
        joinsSql: Prisma.sql`
          LEFT JOIN LATERAL (
            SELECT COUNT(*) AS campsite_count
            FROM rst.recreation_defined_campsite rdc
            WHERE rdc.rec_resource_id = rr.rec_resource_id
          ) campsite_agg ON TRUE
        `,
        orderBySql: Prisma.sql`campsite_agg.campsite_count ${directionSql}`,
      };
    case 'district':
      return {
        joinsSql: Prisma.sql`
          LEFT JOIN rst.recreation_district_code rdco
            ON rdco.district_code = rr.district_code
        `,
        orderBySql: Prisma.sql`COALESCE(rdco.description, '') ${directionSql}`,
      };
    case 'status':
      return {
        joinsSql: Prisma.sql`
          LEFT JOIN rst.recreation_status rs
            ON rs.rec_resource_id = rr.rec_resource_id
          LEFT JOIN rst.recreation_status_code rsc
            ON rsc.status_code = rs.status_code
        `,
        orderBySql: Prisma.sql`COALESCE(rsc.description, ${OPEN_STATUS.DESCRIPTION}) ${directionSql}`,
      };
    case 'type':
      return {
        joinsSql: Prisma.sql`
          LEFT JOIN rst.recreation_resource_type_view_admin rrtva
            ON rrtva.rec_resource_id = rr.rec_resource_id
        `,
        orderBySql: Prisma.sql`COALESCE(rrtva.description, '') ${directionSql}`,
      };
    case 'activities':
      return {
        joinsSql: Prisma.sql`
          LEFT JOIN LATERAL (
            SELECT string_agg(
              DISTINCT COALESCE(rac.description, ''),
              ', ' ORDER BY COALESCE(rac.description, '')
            ) AS activity_values
            FROM rst.recreation_activity ra
            LEFT JOIN rst.recreation_activity_code rac
              ON rac.recreation_activity_code = ra.recreation_activity_code
            WHERE ra.rec_resource_id = rr.rec_resource_id
          ) activity_agg ON TRUE
        `,
        orderBySql: Prisma.sql`COALESCE(activity_agg.activity_values, '') ${directionSql}`,
      };
    case 'access':
      return {
        joinsSql: Prisma.sql`
          LEFT JOIN LATERAL (
            SELECT string_agg(
              DISTINCT COALESCE(rac.description, ''),
              ', ' ORDER BY COALESCE(rac.description, '')
            ) AS access_values
            FROM rst.recreation_access ra
            LEFT JOIN rst.recreation_access_code rac
              ON rac.access_code = ra.access_code
            WHERE ra.rec_resource_id = rr.rec_resource_id
          ) access_agg ON TRUE
        `,
        orderBySql: Prisma.sql`COALESCE(access_agg.access_values, '') ${directionSql}`,
      };
    case 'fee':
      return {
        joinsSql: Prisma.sql`
          LEFT JOIN LATERAL (
            SELECT string_agg(
              fee_value,
              ', ' ORDER BY fee_value
            ) AS fee_values
            FROM (
              SELECT DISTINCT fee_value
              FROM (
                SELECT
                  CASE
                    WHEN EXISTS (
                      SELECT 1
                      FROM rst.recreation_resource_reservation_info rrri
                      WHERE rrri.rec_resource_id = rr.rec_resource_id
                        AND (
                          NULLIF(BTRIM(rrri.reservation_website), '') IS NOT NULL
                          OR NULLIF(BTRIM(rrri.reservation_phone_number), '') IS NOT NULL
                          OR NULLIF(BTRIM(rrri.reservation_email), '') IS NOT NULL
                        )
                    ) THEN 'Reservable'
                  END AS fee_value
                UNION ALL
                SELECT
                  CASE
                    WHEN EXISTS (
                      SELECT 1
                      FROM rst.recreation_fee rf
                      WHERE rf.rec_resource_id = rr.rec_resource_id
                        AND rf.is_deleted = false
                    ) THEN 'Has fees'
                    ELSE 'No fees'
                  END AS fee_value
              ) fee_values
              WHERE fee_value IS NOT NULL
            ) distinct_fee_values
          ) fee_agg ON TRUE
        `,
        orderBySql: Prisma.sql`COALESCE(fee_agg.fee_values, '') ${directionSql}`,
      };
    case 'public_access_status':
      return {
        joinsSql: Prisma.sql`
          LEFT JOIN LATERAL (
            SELECT COALESCE(
              (
                SELECT af.access_status_grouplabel
                FROM rst.act_advisories_flat af
                WHERE af.rec_resource_id = rr.rec_resource_id
                  AND ${ACTIVE_ADVISORY_SQL}
                ORDER BY ${ADVISORY_ORDER_SQL}
                LIMIT 1
              ),
              'Open'
            ) AS public_access_status
          ) advisory_status ON TRUE
        `,
        orderBySql: Prisma.sql`advisory_status.public_access_status ${directionSql}`,
      };
    case 'updated_at':
      return {
        joinsSql: Prisma.empty,
        orderBySql: Prisma.sql`rr.updated_at ${directionSql}`,
      };
  }
}

export function buildDerivedSortCountQuery(whereSql: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`
    SELECT COUNT(*)::bigint AS total
    FROM rst.recreation_resource rr
    ${whereSql}
  `;
}

export function buildDerivedSortIdsQuery({
  whereSql,
  joinsSql,
  orderBySql,
  pageSize,
  offset,
}: {
  whereSql: Prisma.Sql;
  joinsSql: Prisma.Sql;
  orderBySql: Prisma.Sql;
  pageSize: number;
  offset: number;
}): Prisma.Sql {
  return Prisma.sql`
    SELECT rr.rec_resource_id
    FROM rst.recreation_resource rr
    ${joinsSql}
    ${whereSql}
    ORDER BY ${orderBySql}, rr.rec_resource_id ASC
    LIMIT ${pageSize}
    OFFSET ${offset}
  `;
}

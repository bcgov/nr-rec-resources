// URL state for the Requests table, so sort/page survive going into a resource and back

export const REQUESTS_SORT_KEYS = [
  'rec_resource_id',
  'name',
  'recreation_district',
  'natural_resource_district',
  'recreation_type',
  'geometry_type',
  'feature_count',
  'requested_at',
] as const;

export type RequestsSortKey = (typeof REQUESTS_SORT_KEYS)[number];
export type RequestsSortDirection = 'asc' | 'desc';

export const REQUESTS_PAGE_SIZE_OPTIONS = [10, 25, 50];
export const DEFAULT_REQUESTS_PAGE_SIZE = 25;

export interface RequestsSearch {
  sort?: RequestsSortKey;
  dir?: RequestsSortDirection;
  /** 1-based */
  page?: number;
  page_size?: number;
}

const toPositiveInt = (value: unknown): number | undefined => {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
};

// drops anything invalid or default so the URL stays clean
export function validateRequestsSearch(
  search: Record<string, unknown>,
): RequestsSearch {
  const sort = REQUESTS_SORT_KEYS.find((key) => key === search.sort);
  const dir: RequestsSortDirection = search.dir === 'desc' ? 'desc' : 'asc';
  const page = toPositiveInt(search.page);
  const pageSize = toPositiveInt(search.page_size);
  const result: RequestsSearch = {};

  if (sort) {
    result.sort = sort;
    result.dir = dir;
  }

  if (page && page > 1) {
    result.page = page;
  }

  if (
    pageSize &&
    pageSize !== DEFAULT_REQUESTS_PAGE_SIZE &&
    REQUESTS_PAGE_SIZE_OPTIONS.includes(pageSize)
  ) {
    result.page_size = pageSize;
  }

  return result;
}

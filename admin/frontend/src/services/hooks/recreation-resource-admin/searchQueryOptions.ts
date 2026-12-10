import type { AdminSearchRouteState } from '@/pages/search/types';
import type {
  AdminSearchResponseDto,
  RecreationResourcesApi,
  ResponseError,
  SearchRecreationResourcesEstablishedEnum,
  SearchRecreationResourcesRequest,
  SearchRecreationResourcesEstablishedEnum,
  SearchRecreationResourcesSortEnum,
} from '@/services/recreation-resource-admin';
import { createRetryHandler } from '@/services/hooks/recreation-resource-admin/helpers';
import { RECREATION_RESOURCE_QUERY_KEYS } from '@/services/hooks/recreation-resource-admin/queryKeys';
import { trackSiteSearch } from '@shared/utils';

const ADMIN_SEARCH_QUERY_STALE_TIME_MS = 30 * 1000;
// same category as the public site
const MATOMO_SITE_SEARCH_CATEGORY = 'Search and filter query';

const WEBSITE_VISIBILITY_TO_BOOLEAN: Record<string, boolean> = {
  visible: true,
  hidden: false,
};

type AdminSearchRequest = Omit<SearchRecreationResourcesRequest, 'pageSize'> & {
  pageSize?: number;
};

export function buildAdminSearchRequest(
  search: AdminSearchRouteState,
): AdminSearchRequest {
  const mappedWebsiteVisibility = search.visibleOnWebsite
    ? WEBSITE_VISIBILITY_TO_BOOLEAN[search.visibleOnWebsite]
    : undefined;

  return {
    q: search.q || undefined,
    sort: search.sort as SearchRecreationResourcesSortEnum,
    page: search.page,
    pageSize: search.page_size,
    type: search.type.length ? search.type : undefined,
    district: search.district.length ? search.district : undefined,
    activities: search.activities.length ? search.activities : undefined,
    access: search.access.length ? search.access : undefined,
    closestCommunity: search.closestCommunity.length
      ? search.closestCommunity
      : undefined,
    displayOnPublicSite:
      mappedWebsiteVisibility !== undefined
        ? [mappedWebsiteVisibility]
        : undefined,
    establishmentDateFrom: search.establishment_date_from,
    establishmentDateTo: search.establishment_date_to,
    established: search.established as
      | SearchRecreationResourcesEstablishedEnum
      | undefined,
    publicAccessStatus: search.publicAccessStatus.length
      ? search.publicAccessStatus
      : undefined,
    recStatus: search.recStatus.length ? search.recStatus : undefined,
  };
}

export function getAdminSearchQueryOptions(
  apiClient: RecreationResourcesApi,
  search: AdminSearchRouteState,
) {
  const request = buildAdminSearchRequest(search);
  return {
    queryKey: RECREATION_RESOURCE_QUERY_KEYS.search(
      request as SearchRecreationResourcesRequest,
    ),
    queryFn: async (): Promise<AdminSearchResponseDto> => {
      const response = await apiClient.searchRecreationResources(
        request as SearchRecreationResourcesRequest,
      );

      trackSiteSearch({
        keyword: JSON.stringify(request),
        category: MATOMO_SITE_SEARCH_CATEGORY,
        resultsCount: response.total,
      });

      return response;
    },
    retry: createRetryHandler(),
    staleTime: ADMIN_SEARCH_QUERY_STALE_TIME_MS,
  } satisfies {
    queryKey: ReturnType<typeof RECREATION_RESOURCE_QUERY_KEYS.search>;
    queryFn: () => Promise<AdminSearchResponseDto>;
    retry: (failureCount: number, error: ResponseError) => boolean;
    staleTime: number;
  };
}

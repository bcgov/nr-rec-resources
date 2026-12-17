import {
  AdminSearchFilters,
  AdminSearchRouteState,
} from '@/pages/search/types';
import { DEFAULT_ADMIN_SEARCH_STATE } from '@/pages/search/constants';
import type { AdminSearchSort } from '@/pages/search/searchDefinitions';

type SerializedListFilterFields =
  | 'type'
  | 'district'
  | 'activities'
  | 'access'
  | 'closestCommunity'
  | 'publicAccessStatus'
  | 'recStatus';

export type SerializedAdminSearchRouteState = Partial<
  Omit<AdminSearchRouteState, SerializedListFilterFields | 'sort'> & {
    sort: string;
  } & Record<SerializedListFilterFields, string>
>;

function serializeListFilter(values: string[]): string | undefined {
  return values.length > 0 ? values.join('_') : undefined;
}

function serializeSort(sort: AdminSearchSort): string {
  const [field, direction] = sort.split(':');
  return `${field}_${direction}`;
}

export const serializeAdminSearchRouteState = (
  state: AdminSearchRouteState,
): SerializedAdminSearchRouteState => {
  const search: SerializedAdminSearchRouteState = {};

  const trimmedQuery = state.q.trim();
  if (trimmedQuery) {
    search.q = trimmedQuery;
  }

  if (state.sort !== DEFAULT_ADMIN_SEARCH_STATE.sort) {
    search.sort = serializeSort(state.sort);
  }

  if (state.page !== DEFAULT_ADMIN_SEARCH_STATE.page) {
    search.page = state.page;
  }

  if (state.page_size !== DEFAULT_ADMIN_SEARCH_STATE.page_size) {
    search.page_size = state.page_size;
  }

  if (state.type.length > 0) {
    search.type = serializeListFilter(state.type);
  }

  if (state.district.length > 0) {
    search.district = serializeListFilter(state.district);
  }

  if (state.activities.length > 0) {
    search.activities = serializeListFilter(state.activities);
  }

  if (state.closestCommunity.length > 0) {
    search.closestCommunity = serializeListFilter(state.closestCommunity);
  }

  if (state.visibleOnWebsite) {
    search.visibleOnWebsite = state.visibleOnWebsite;
  }

  if (state.establishment_date_from) {
    search.establishment_date_from = state.establishment_date_from;
  }

  if (state.establishment_date_to) {
    search.establishment_date_to = state.establishment_date_to;
  }

  if (state.access.length > 0) {
    search.access = serializeListFilter(state.access);
  }

  if (state.established) {
    search.established = state.established;
  }

  if (state.publicAccessStatus.length > 0) {
    search.publicAccessStatus = serializeListFilter(state.publicAccessStatus);
  }

  if (state.recStatus.length > 0) {
    search.recStatus = serializeListFilter(state.recStatus);
  }

  // only matters while no file status is picked
  if (state.noDefaultStatus && state.recStatus.length === 0) {
    search.noDefaultStatus = true;
  }

  return search;
};

export const submitAdminSearchQuery = (
  state: AdminSearchRouteState,
  query: string,
): AdminSearchRouteState => ({
  ...state,
  q: query.trim(),
  page: 1,
});

export const setAdminSearchSort = (
  state: AdminSearchRouteState,
  sort: AdminSearchSort,
): AdminSearchRouteState => ({
  ...state,
  sort,
});

export const setAdminSearchPage = (
  state: AdminSearchRouteState,
  page: number,
): AdminSearchRouteState => ({
  ...state,
  page,
});

export const setAdminSearchPageSize = (
  state: AdminSearchRouteState,
  pageSize: number,
): AdminSearchRouteState => ({
  ...state,
  page: 1,
  page_size: pageSize,
});

const setFilterState = (
  state: AdminSearchRouteState,
  nextFilters: Partial<AdminSearchFilters>,
): AdminSearchRouteState => ({
  ...state,
  ...nextFilters,
  page: 1,
});

export const setAdminSearchTypeFilter = (
  state: AdminSearchRouteState,
  type: string[],
): AdminSearchRouteState => setFilterState(state, { type });

export const setAdminSearchDistrictFilter = (
  state: AdminSearchRouteState,
  district: string[],
): AdminSearchRouteState => setFilterState(state, { district });

export const setAdminSearchActivitiesFilter = (
  state: AdminSearchRouteState,
  activities: string[],
): AdminSearchRouteState => setFilterState(state, { activities });

export const setAdminSearchAccessFilter = (
  state: AdminSearchRouteState,
  access: string[],
): AdminSearchRouteState => setFilterState(state, { access });

export const setAdminSearchClosestCommunityFilter = (
  state: AdminSearchRouteState,
  closestCommunity: string[],
): AdminSearchRouteState => setFilterState(state, { closestCommunity });

export const setAdminSearchVisibleOnWebsiteFilter = (
  state: AdminSearchRouteState,
  visibleOnWebsite: AdminSearchRouteState['visibleOnWebsite'],
): AdminSearchRouteState => setFilterState(state, { visibleOnWebsite });

export const setAdminSearchEstablishmentDateFromFilter = (
  state: AdminSearchRouteState,
  establishmentDateFrom: AdminSearchRouteState['establishment_date_from'],
): AdminSearchRouteState =>
  setFilterState(state, {
    establishment_date_from: establishmentDateFrom || undefined,
  });

export const setAdminSearchEstablishmentDateToFilter = (
  state: AdminSearchRouteState,
  establishmentDateTo: AdminSearchRouteState['establishment_date_to'],
): AdminSearchRouteState =>
  setFilterState(state, {
    establishment_date_to: establishmentDateTo || undefined,
  });

export const setAdminSearchEstablishedFilter = (
  state: AdminSearchRouteState,
  established: AdminSearchRouteState['established'],
): AdminSearchRouteState =>
  setFilterState(state, {
    established: established || undefined,
  });

export const setAdminSearchPublicAccessStatusFilter = (
  state: AdminSearchRouteState,
  publicAccessStatus: string[],
): AdminSearchRouteState => setFilterState(state, { publicAccessStatus });

export const setAdminSearchRecStatusFilter = (
  state: AdminSearchRouteState,
  recStatus: string[],
): AdminSearchRouteState => setFilterState(state, { recStatus });

export const clearAdminSearchState = (
  state: AdminSearchRouteState,
): AdminSearchRouteState => ({
  ...state,
  ...DEFAULT_ADMIN_SEARCH_STATE,
  page: 1,
});

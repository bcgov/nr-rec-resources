import { Button, Card, Stack } from 'react-bootstrap';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFilter } from '@fortawesome/free-solid-svg-icons';
import { PageLayout } from '@/components/page-layout';
import { useAdminSearchController } from '@/pages/search/hooks/useAdminSearchController';
import { useAdminSearchColumns } from '@/pages/search/hooks/useAdminSearchColumns';
import { SearchSubmitBar } from '@/pages/search/components/SearchSubmitBar';
import { FilterAccordion } from '@/pages/search/components/FilterAccordion';
import { AppliedFilterChips } from '@/pages/search/components/AppliedFilterChips';
import { ColumnVisibilityMenu } from '@/pages/search/components/ColumnVisibilityMenu';
import { SavedSearchFiltersMenu } from '@/pages/search/components/SavedSearchFiltersMenu';
import { SearchResultsTable } from '@/pages/search/components/SearchResultsTable';
import { SearchResultsPagination } from '@/pages/search/components/SearchResultsPagination';
import { SearchResultsSummary } from '@/pages/search/components/SearchResultsSummary';
import { Route } from '@/routes';
import { resolveAdminSearchRouteState } from '@/pages/search/utils/searchSchema';
import './SearchPage.scss';

export function SearchPage() {
  const search = resolveAdminSearchRouteState(Route.useSearch());
  const controller = useAdminSearchController(search);
  const columns = useAdminSearchColumns();
  const filterDraftKey = JSON.stringify({
    type: search.type,
    district: search.district,
    activities: search.activities,
    access: search.access,
    closestCommunity: search.closestCommunity,
    visibleOnWebsite: search.visibleOnWebsite,
    establishment_date_from: search.establishment_date_from,
    establishment_date_to: search.establishment_date_to,
    established: search.established,
    publicAccessStatus: search.publicAccessStatus,
    recStatus: search.recStatus,
  });

  const addCommunityFilter = (communityId: string) => {
    controller.addClosestCommunity(communityId);
  };

  return (
    <PageLayout>
      <Stack gap={4} className="search-page">
        <h1 className="mb-2">Search</h1>

        <Card body>
          <Stack gap={3}>
            <SearchSubmitBar
              key={search.q}
              committedQuery={search.q}
              onSubmit={controller.submitQuery}
              onFilterCommunity={addCommunityFilter}
            />
          </Stack>
        </Card>

        <Card body>
          <Stack gap={3}>
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-3">
              <h2 className="mb-0 h3">Results</h2>
              <Stack
                direction="horizontal"
                gap={3}
                className="justify-content-end flex-wrap"
              >
                <ColumnVisibilityMenu
                  visibleColumns={columns.visibleColumns}
                  onToggle={columns.toggleColumn}
                />
                <SavedSearchFiltersMenu
                  filters={{
                    type: search.type,
                    district: search.district,
                    activities: search.activities,
                    access: search.access,
                    closestCommunity: search.closestCommunity,
                    visibleOnWebsite: search.visibleOnWebsite,
                    establishment_date_from: search.establishment_date_from,
                    establishment_date_to: search.establishment_date_to,
                    established: search.established,
                    publicAccessStatus: search.publicAccessStatus,
                    recStatus: search.recStatus,
                  }}
                  columns={columns.visibleColumns}
                  sort={search.sort}
                  onApply={(saved) => {
                    columns.setVisibleColumns(saved.columns);
                    controller.applySavedSearch(saved.filters, saved.sort);
                  }}
                />
                <Button
                  variant="outline-primary"
                  onClick={controller.toggleFilterPanel}
                  className={`control-button d-flex align-items-center gap-2${
                    controller.isFilterPanelOpen ? ' is-active' : ''
                  }`}
                >
                  <FontAwesomeIcon
                    icon={faFilter}
                    className="d-none d-sm-inline"
                  />
                  Filters
                </Button>
              </Stack>
            </div>

            <FilterAccordion
              key={filterDraftKey}
              search={search}
              controller={controller}
              showTrigger={false}
            />

            <div className="d-flex flex-column flex-lg-row justify-content-between align-items-start gap-3 mb-3">
              <div>
                <SearchResultsSummary
                  isLoading={controller.isResultsFetching}
                  total={controller.total}
                  query={search.q}
                />
              </div>
              {controller.hasAppliedState && (
                <AppliedFilterChips chips={controller.appliedFilterChips} />
              )}
            </div>

            <SearchResultsTable
              rows={controller.results}
              visibleColumns={columns.visibleColumns}
              sort={search.sort}
              pagination={controller.pagination}
              isLoading={controller.isResultsFetching}
              onSortChange={controller.setSort}
            />

            <SearchResultsPagination pagination={controller.pagination} />
          </Stack>
        </Card>
      </Stack>
    </PageLayout>
  );
}

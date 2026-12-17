import { ROUTE_PATHS } from '@/constants/routes';
import { readAdminSearchLastSearch } from '@/pages/search/utils/storage';
import { BreadcrumbItem } from '@shared/components/breadcrumbs';

// Home crumb that reopens search with the filters staff last used
export const homeBreadcrumb = (): BreadcrumbItem => ({
  label: 'Home',
  href: ROUTE_PATHS.LANDING,
  search: readAdminSearchLastSearch(),
});

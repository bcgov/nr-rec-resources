import { createFileRoute } from '@tanstack/react-router';
import { ExportsPage } from '@/pages/exports-page/ExportsPage';
import { BreadcrumbItem } from '@shared/components/breadcrumbs';
import { homeBreadcrumb } from '@/utils/breadcrumbs';

export const Route = createFileRoute('/exports')({
  component: ExportsRoute,
  beforeLoad: () => ({
    breadcrumb: (): BreadcrumbItem[] => [
      homeBreadcrumb(),
      {
        label: 'Data export',
        href: '/exports',
      },
    ],
  }),
});

function ExportsRoute() {
  return <ExportsPage />;
}

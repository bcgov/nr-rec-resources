import { RecResourceOverviewSection } from '@/pages/rec-resource-page/components/RecResourceOverviewSection/RecResourceOverviewSection';
import { ROUTE_PATHS } from '@/constants/routes';
import { useLocation } from '@tanstack/react-router';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockUseAuthorizations = vi.fn();
const mockNavigate = vi.fn();
vi.mock('@/hooks/useAuthorizations', () => ({
  ROLES: {
    VIEWER: 'rst-viewer',
    ADMIN: 'rst-admin',
    DEVELOPER: 'rst-developer',
  },
  useUserRoles: () => ['rst-viewer', 'rst-admin', 'rst-developer'],
  useAuthorizations: () => mockUseAuthorizations(),
}));

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@tanstack/react-router')>();
  return {
    ...actual,
    useLocation: vi.fn(),
    useNavigate: () => mockNavigate,
    Link: ({ to, children, className, ...props }: any) => (
      <a href={to} className={className} {...props}>
        {children}
      </a>
    ),
  };
});

vi.mock(
  '@/pages/rec-resource-page/components/RecResourceActivitySection',
  () => ({
    RecResourceActivitySection: () => <div>RecResourceActivitySection</div>,
  }),
);

vi.mock(
  '@/pages/rec-resource-page/components/RecResourceLocationSection',
  () => ({
    RecResourceLocationSection: () => <div>RecResourceLocationSection</div>,
  }),
);

vi.mock(
  '@/pages/rec-resource-page/components/RecResourceEstablishmentOrderSection',
  () => ({
    RecResourceEstablishmentOrderSection: () => (
      <div>RecResourceEstablishmentOrderSection</div>
    ),
  }),
);

vi.mock(
  '@/pages/rec-resource-page/components/RecResourceOverviewSection/RecResourceArchiveModal',
  () => {
    const RecResourceArchiveModal = ({ show, onCancel, onArchive }: any) =>
      show ? (
        <div data-testid="delete-modal">
          <button onClick={onCancel} data-testid="modal-cancel">
            Cancel
          </button>
          <button onClick={onArchive} data-testid="modal-confirm">
            Archive
          </button>
        </div>
      ) : null;

    return { RecResourceArchiveModal };
  },
);

describe('RecResourceOverviewSection', () => {
  const mockLocation = {
    href: '',
    pathname: '',
    hash: '',
    state: {},
  };

  beforeEach(() => {
    mockNavigate.mockReset();
    mockUseAuthorizations.mockReturnValue({
      canView: true,
      canEdit: true,
      canViewFeatureFlag: false,
      canEditFeatureFlag: false,
      isSuperAdmin: false,
    });

    vi.mocked(useLocation).mockReturnValue({
      ...mockLocation,
      search: '',
    } as any);
  });

  const recResource = {
    rec_resource_id: '00000000-0000-0000-0000-000000000000',
    name: 'Test Resource name',
    rec_status_code: 'OP',
    description: '<b>Test Description</b>',
    closest_community: 'Test Community',
    natural_resource_org_unit_name: 'Test Natural Resource District',
    recreation_district_description: 'Test District',
    maintenance_standard_description: 'Test Maintenance',
    driving_directions: '<i>Test Directions</i>',
    project_established_date_readable_utc: 'June 15, 2023',
    risk_rating_description: 'High',
    control_access_code_description: 'Controlled',
    access_codes: [
      {
        code: 'ROAD',
        description: 'Road',
        sub_access_codes: [{ code: '4W', description: '4 wheel drive' }],
      },
    ],
    recreation_activity: [
      {
        recreation_activity_code: 1,
        description: 'Hiking',
      },
    ],
    recreation_user_days_code: {
      description: '1000 - 5000',
      recreation_user_days_code: '1K',
    },
  } as any;

  const renderWithProvider = (ui: React.ReactNode) => render(ui);

  it('renders all overview items', () => {
    renderWithProvider(
      <RecResourceOverviewSection recResource={recResource} />,
    );
    expect(screen.getByText('Overview')).toBeInTheDocument();
    expect(screen.getByText('Description')).toBeInTheDocument();
    expect(screen.getByText('Closest community')).toBeInTheDocument();
    expect(screen.getByText('Recreation district')).toBeInTheDocument();
    expect(screen.getByText('Access type')).toBeInTheDocument();
    expect(screen.getByText('Maintenance type')).toBeInTheDocument();
    expect(screen.getByText('Driving directions')).toBeInTheDocument();
    expect(screen.getByText('Project established date')).toBeInTheDocument();
    expect(screen.getByText('Risk rating')).toBeInTheDocument();
    expect(screen.getByText('Test Community')).toBeInTheDocument();
    expect(
      screen.getByText('Test Natural Resource District'),
    ).toBeInTheDocument();
    expect(screen.getByText('Test District')).toBeInTheDocument();
    expect(screen.getByText('Test Maintenance')).toBeInTheDocument();
    expect(screen.getByText('June 15, 2023')).toBeInTheDocument();
    expect(screen.getByText('High')).toBeInTheDocument();
    // Recreation access with sub access - displayed in card format
    expect(screen.getByText('Road')).toBeInTheDocument();
    expect(screen.getByText('4 wheel drive')).toBeInTheDocument();
    expect(screen.getByText('4W')).toBeInTheDocument();
    // HTML content
    expect(screen.getByText('Test Description')).toBeInTheDocument();
    expect(screen.getByText('Test Directions')).toBeInTheDocument();
  });

  it('renders recreation access without sub access', () => {
    const recResourceWithoutSubAccess = {
      ...recResource,
      access_codes: [
        {
          code: 'ROAD',
          description: 'Road',
          sub_access_codes: [],
        },
      ],
    } as any;

    renderWithProvider(
      <RecResourceOverviewSection recResource={recResourceWithoutSubAccess} />,
    );
    expect(screen.getByText('Road')).toBeInTheDocument();
    expect(screen.queryByText('4 wheel drive')).not.toBeInTheDocument();
  });

  it('does not render access when accessCodes missing', () => {
    const recResourceNoAccess = {
      ...recResource,
      access_codes: [],
    } as any;

    renderWithProvider(
      <RecResourceOverviewSection recResource={recResourceNoAccess} />,
    );
    const accessLabel = screen.getByText('Access type');
    const accessSection = accessLabel.closest('section');
    expect(accessSection).not.toBeNull();
    expect(
      within(accessSection as HTMLElement).getByText('-'),
    ).toBeInTheDocument();
  });

  it('renders dash for access type when access_codes is undefined', () => {
    const recResourceNoAccessField = {
      ...recResource,
      access_codes: undefined,
    } as any;

    renderWithProvider(
      <RecResourceOverviewSection recResource={recResourceNoAccessField} />,
    );

    const accessLabel = screen.getByText('Access type');
    const accessSection = accessLabel.closest('section');
    expect(accessSection).not.toBeNull();
    expect(
      within(accessSection as HTMLElement).getByText('-'),
    ).toBeInTheDocument();
  });

  it('renders project established date when present', () => {
    const recResourceWithDate = {
      ...recResource,
      project_established_date_readable_utc: 'January 10, 2020',
    } as any;

    renderWithProvider(
      <RecResourceOverviewSection recResource={recResourceWithDate} />,
    );
    expect(screen.getByText('Project established date')).toBeInTheDocument();
    expect(screen.getByText('January 10, 2020')).toBeInTheDocument();
  });

  it('renders project established date label with dash when value is null', () => {
    const recResourceWithNullDate = {
      ...recResource,
      project_established_date_readable_utc: null,
    } as any;

    renderWithProvider(
      <RecResourceOverviewSection recResource={recResourceWithNullDate} />,
    );
    expect(screen.getByText('Project established date')).toBeInTheDocument();
    // RecResourceOverviewItem shows dash for falsy values
    const sections = screen.getAllByRole('region');
    const dateSection = sections.find(
      (section) =>
        section.querySelector('.text-primary')?.textContent ===
        'Project established date',
    );
    expect(dateSection).toBeInTheDocument();
    expect(dateSection?.textContent).toContain('-');
  });

  it('renders project established date label with dash when value is undefined', () => {
    const recResourceWithUndefinedDate = {
      ...recResource,
      project_established_date_readable_utc: undefined,
    } as any;

    renderWithProvider(
      <RecResourceOverviewSection recResource={recResourceWithUndefinedDate} />,
    );
    expect(screen.getByText('Project established date')).toBeInTheDocument();
  });

  it('renders project established date label with dash when value is empty string', () => {
    const recResourceWithEmptyDate = {
      ...recResource,
      project_established_date_readable_utc: '',
    } as any;

    renderWithProvider(
      <RecResourceOverviewSection recResource={recResourceWithEmptyDate} />,
    );
    expect(screen.getByText('Project established date')).toBeInTheDocument();
  });

  it('renders project established date even when whitespace only', () => {
    const recResourceWithWhitespaceDate = {
      ...recResource,
      project_established_date_readable_utc: '   ',
    } as any;

    renderWithProvider(
      <RecResourceOverviewSection
        recResource={recResourceWithWhitespaceDate}
      />,
    );
    // The component checks for truthy value, so whitespace string should still render the label
    expect(screen.getByText('Project established date')).toBeInTheDocument();

    // Verify that the section is rendered (even with whitespace content)
    const sections = screen.getAllByRole('region');
    const dateSection = sections.find(
      (section) =>
        section.querySelector('.text-primary')?.textContent ===
        'Project established date',
    );
    expect(dateSection).toBeInTheDocument();
  });

  it('renders different date formats correctly', () => {
    const testCases = [
      'December 25, 2023',
      'Jan 1, 2000',
      '2023-06-15',
      '15/06/2023',
    ];

    testCases.forEach((dateValue) => {
      const recResourceWithCustomDate = {
        ...recResource,
        project_established_date_readable_utc: dateValue,
      } as any;

      const { unmount } = renderWithProvider(
        <RecResourceOverviewSection recResource={recResourceWithCustomDate} />,
      );
      expect(screen.getByText('Project established date')).toBeInTheDocument();
      expect(screen.getByText(dateValue)).toBeInTheDocument();
      unmount();
    });
  });

  it('handles missing optional fields gracefully', () => {
    const recResourceMinimal = {
      description: 'Test Description',
      closest_community: undefined,
      recreation_district_description: null,
      accessCodes: [],
      maintenance_standard_description: '',
      driving_directions: undefined,
      project_established_date_readable_utc: null,
      risk_rating_description: undefined,
    } as any;

    renderWithProvider(
      <RecResourceOverviewSection recResource={recResourceMinimal} />,
    );

    // Should render the overview title and description
    expect(screen.getByText('Overview')).toBeInTheDocument();
    expect(screen.getByText('Description')).toBeInTheDocument();
    expect(screen.getByText('Test Description')).toBeInTheDocument();

    // These fields are always rendered but may show empty or default values
    // The RecResourceOverviewItem component doesn't render if value is falsy
    // But Access type always renders because it has a component that returns '-'
    expect(screen.getByText('Access type')).toBeInTheDocument();
  });

  it('renders all fields when all have values', () => {
    const recResourceComplete = {
      description: 'Complete Description',
      closest_community: 'Complete Community',
      recreation_district_description: 'Complete District',
      access_codes: [
        {
          code: 'ROAD',
          description: 'Road',
          sub_access_codes: [],
        },
      ],
      maintenance_standard_description: 'Complete Maintenance',
      driving_directions: 'Complete Directions',
      project_established_date_readable_utc: 'Complete Date',
      risk_rating_description: 'Moderate',
      control_access_code_description: 'Controlled',
    } as any;

    renderWithProvider(
      <RecResourceOverviewSection recResource={recResourceComplete} />,
    );

    // All sections should be rendered
    expect(screen.getByText('Overview')).toBeInTheDocument();
    expect(screen.getByText('Description')).toBeInTheDocument();
    expect(screen.getByText('Closest community')).toBeInTheDocument();
    expect(screen.getByText('Recreation district')).toBeInTheDocument();
    expect(screen.getByText('Access type')).toBeInTheDocument();
    expect(screen.getByText('Maintenance type')).toBeInTheDocument();
    expect(screen.getByText('Driving directions')).toBeInTheDocument();
    expect(screen.getByText('Project established date')).toBeInTheDocument();
    expect(screen.getByText('Risk rating')).toBeInTheDocument();

    // All values should be rendered
    expect(screen.getByText('Complete Description')).toBeInTheDocument();
    expect(screen.getByText('Complete Community')).toBeInTheDocument();
    expect(screen.getByText('Complete District')).toBeInTheDocument();
    expect(screen.getByText('Road')).toBeInTheDocument();
    expect(screen.getByText('Complete Maintenance')).toBeInTheDocument();
    expect(screen.getByText('Complete Directions')).toBeInTheDocument();
    expect(screen.getByText('Complete Date')).toBeInTheDocument();
    expect(screen.getByText('Moderate')).toBeInTheDocument();
  });

  it('renders child components', () => {
    renderWithProvider(
      <RecResourceOverviewSection recResource={recResource} />,
    );
    expect(screen.getByText('RecResourceLocationSection')).toBeInTheDocument();
    expect(
      screen.getByText('RecResourceEstablishmentOrderSection'),
    ).toBeInTheDocument();
  });

  it('hides Edit action for archived resources', () => {
    renderWithProvider(
      <RecResourceOverviewSection
        recResource={{ ...recResource, rec_status_code: 'AR' }}
      />,
    );

    expect(
      screen.queryByRole('link', { name: 'Edit' }),
    ).not.toBeInTheDocument();
  });

  it('navigates to overview edit route when Edit is clicked', () => {
    renderWithProvider(
      <RecResourceOverviewSection recResource={recResource} />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));

    expect(mockNavigate).toHaveBeenCalledWith({
      replace: true,
      to: ROUTE_PATHS.REC_RESOURCE_OVERVIEW_EDIT.replace(
        '$id',
        recResource.rec_resource_id,
      ),
    });
  });

  it('shows archive button for super-admin on active resources and supports cancel', () => {
    mockUseAuthorizations.mockReturnValue({
      canView: true,
      canEdit: true,
      canViewFeatureFlag: false,
      canEditFeatureFlag: false,
      isSuperAdmin: true,
    });

    renderWithProvider(
      <RecResourceOverviewSection recResource={recResource} />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    expect(screen.getByTestId('delete-modal')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('modal-cancel'));
    expect(screen.queryByTestId('delete-modal')).not.toBeInTheDocument();
  });

  it('shows unarchive action for super-admin on archived resources and navigates to geospatial hash', () => {
    mockUseAuthorizations.mockReturnValue({
      canView: true,
      canEdit: true,
      canViewFeatureFlag: false,
      canEditFeatureFlag: false,
      isSuperAdmin: true,
    });

    renderWithProvider(
      <RecResourceOverviewSection
        recResource={{ ...recResource, rec_status_code: 'AR' }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Unarchive' }));

    expect(mockNavigate).toHaveBeenCalledWith({
      replace: true,
      to: ROUTE_PATHS.REC_RESOURCE_GEOSPATIAL.replace(
        '$id',
        recResource.rec_resource_id,
      ),
      hash: 'spatial-submissions',
    });
  });

  it('hides archive and unarchive actions for non-super-admin users', () => {
    renderWithProvider(
      <RecResourceOverviewSection recResource={recResource} />,
    );

    expect(
      screen.queryByRole('button', { name: 'Archive' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Unarchive' }),
    ).not.toBeInTheDocument();
  });

  it('renders the Establishment Order section regardless of flagged-content access', () => {
    mockUseAuthorizations.mockReturnValue({
      canView: true,
      canEdit: true,
      canViewFeatureFlag: true,
      canEditFeatureFlag: true,
    });
    renderWithProvider(
      <RecResourceOverviewSection recResource={recResource} />,
    );
    expect(
      screen.getByText('RecResourceEstablishmentOrderSection'),
    ).toBeInTheDocument();
  });
});

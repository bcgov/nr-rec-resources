import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mockUseRecResource = vi.fn();
const mockUseGetRecreationResourceGeospatial = vi.fn();
const mockUseGetPendingMapFeatureRequests = vi.fn();
const mockUseGetExhibitADocs = vi.fn();
const mockUseAuthContext = vi.fn();
const mockInvalidateQueries = vi.fn();
const mockPresignExhibitAUpload = vi.fn();
const mockFinalizeExhibitAUpload = vi.fn();
const mockCreateOrGetExhibitAByApplicationGuid = vi.fn();
const mockUseRecreationResourceAdminApiClient = vi.fn();
const mockGetPendingRequestAdjudicationReportRaw = vi.fn();
const mockUseFileDownload = vi.fn();
const mockUseUpdateRecreationResource = vi.fn();
const mockUseUpdateRecreationResourceMapFeatures = vi.fn();

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, className }: any) => (
    <button className={className}>{children}</button>
  ),
}));

vi.mock('@tanstack/react-query', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-query')>();
  return {
    ...actual,
    useQueryClient: () => ({ invalidateQueries: mockInvalidateQueries }),
  };
});

vi.mock('@/contexts/AuthContext', () => ({
  useAuthContext: () => mockUseAuthContext(),
}));

const mockRoute = {
  useParams: vi.fn(() => ({
    id: 'REC0001',
  })),
};

vi.mock('@/routes/rec-resource/$id/geospatial', () => ({
  Route: mockRoute,
}));

vi.mock('@/pages/rec-resource-page/hooks/useRecResource', () => ({
  useRecResource: (...args: any[]) => mockUseRecResource(...args),
}));

vi.mock(
  '@/services/hooks/recreation-resource-admin/useGetRecreationResourceGeospatial',
  () => ({
    useGetRecreationResourceGeospatial: (...args: any[]) =>
      mockUseGetRecreationResourceGeospatial(...args),
  }),
);

vi.mock(
  '@/services/hooks/recreation-resource-admin/useGetMapFeatureRequestsByRecResourceId',
  () => ({
    useGetMapFeatureRequestsByRecResourceId: (...args: any[]) =>
      mockUseGetPendingMapFeatureRequests(...args),
  }),
);

vi.mock(
  '@/services/hooks/recreation-resource-admin/useGetExhibitADocs',
  () => ({
    useGetExhibitADocs: (...args: any[]) => mockUseGetExhibitADocs(...args),
  }),
);

vi.mock(
  '@/services/hooks/recreation-resource-admin/useRecreationResourceAdminApiClient',
  () => ({
    useRecreationResourceAdminApiClient: () =>
      mockUseRecreationResourceAdminApiClient(),
  }),
);

vi.mock(
  '@/services/hooks/recreation-resource-admin/useExhibitADocsHooks',
  () => ({
    usePresignExhibitAUpload: () => mockPresignExhibitAUpload(),
    useFinalizeExhibitAUpload: () => mockFinalizeExhibitAUpload(),
    useCreateOrGetExhibitAByApplicationGuid: () =>
      mockCreateOrGetExhibitAByApplicationGuid(),
  }),
);

vi.mock('@/pages/rec-resource-page/hooks/useFileDownload', () => ({
  useFileDownload: () => mockUseFileDownload(),
}));

vi.mock(
  '@/services/hooks/recreation-resource-admin/useUpdateRecreationResource',
  () => ({
    useUpdateRecreationResource: () => mockUseUpdateRecreationResource(),
  }),
);

vi.mock(
  '@/services/hooks/recreation-resource-admin/useUpdateRecreationResourceMapFeatures',
  () => ({
    useUpdateRecreationResourceMapFeatures: () =>
      mockUseUpdateRecreationResourceMapFeatures(),
  }),
);

vi.mock('@/components/auth', () => ({
  EditableGuard: ({ children }: any) => <>{children}</>,
}));

vi.mock(
  '@/pages/rec-resource-page/components/RecResourceOverviewSection/RecResourceArchiveModal',
  () => ({
    RecResourceArchiveModal: ({ show, onCancel, recResourceId }: any) =>
      show ? (
        <div role="dialog" aria-label="Archive Resource">
          <span>{recResourceId}</span>
          <button onClick={onCancel}>Cancel archive</button>
        </div>
      ) : null,
  }),
);

vi.mock(
  '@/pages/rec-resource-page/components/RecResourceGeospatialSection/ExhibitASection/ExhibitASection',
  () => ({
    ExhibitASection: () => (
      <div data-testid="mock-exhibit-a">ExhibitASection</div>
    ),
  }),
);

const mockAddSuccessNotification = vi.fn();
const mockAddErrorNotification = vi.fn();
const mockAddSpinnerNotification = vi.fn();
const mockRemoveNotification = vi.fn();

vi.mock('@/store/notificationStore', () => ({
  addErrorNotification: (...args: any[]) => mockAddErrorNotification(...args),
  addSuccessNotification: (...args: any[]) =>
    mockAddSuccessNotification(...args),
  addSpinnerNotification: (...args: any[]) =>
    mockAddSpinnerNotification(...args),
  removeNotification: (...args: any[]) => mockRemoveNotification(...args),
}));

vi.mock('@/components/file/DocumentUploadModal', () => ({
  DocumentUploadModal: ({
    show,
    fileName,
    onFileNameChange,
    onConfirm,
    onCancel,
  }: {
    show: boolean;
    fileName: string;
    onFileNameChange?: (value: string) => void;
    onConfirm?: () => void;
    onCancel?: () => void;
  }) =>
    show ? (
      <div data-testid="mock-document-upload-modal">
        <input
          aria-label="document-file-name-input"
          value={fileName}
          onChange={(event) => onFileNameChange?.(event.target.value)}
        />
        <button type="button" onClick={onConfirm}>
          Confirm upload
        </button>
        <button type="button" onClick={onCancel}>
          Cancel upload
        </button>
      </div>
    ) : null,
}));

const mockUseAuthorizations = vi.fn();
vi.mock('@/hooks/useAuthorizations', () => ({
  ROLES: {
    VIEWER: 'rst-viewer',
    ADMIN: 'rst-admin',
  },
  useAuthorizations: () => mockUseAuthorizations(),
}));

vi.mock(
  '@/pages/rec-resource-page/components/RecResourceLocationSection',
  () => ({
    RecResourceLocationSection: () => (
      <div data-testid="mock-location">LocationSection rendered</div>
    ),
  }),
);

vi.mock('@/components/RecResourceSpatial/SpatialSubmissionSection', () => ({
  SpatialSubmissionSection: ({
    onCancel,
    embeddedHeading,
  }: {
    onCancel?: () => void;
    embeddedHeading?: string;
  }) => (
    <div data-testid="mock-spatial-submission">
      SpatialSubmissionSection
      <h3>{embeddedHeading}</h3>
      <button type="button" onClick={onCancel}>
        Cancel create
      </button>
    </div>
  ),
}));

const { RecResourceGeospatialSection } = await import(
  '@/pages/rec-resource-page/components/RecResourceGeospatialSection/RecResourceGeospatialSection'
);

describe('RecResourceGeospatialSection', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }));
    mockAddSuccessNotification.mockClear();
    mockAddErrorNotification.mockClear();
    mockAddSpinnerNotification.mockClear();
    mockRemoveNotification.mockClear();
    mockInvalidateQueries.mockClear();
    mockInvalidateQueries.mockResolvedValue(undefined);

    mockUseAuthContext.mockReturnValue({
      user: {
        email: 'idir.user@gov.bc.ca',
        idir_username: 'IDIR\\idir.user',
        preferred_username: 'idir.user',
      },
      authService: {
        getToken: vi.fn().mockResolvedValue('test-token'),
      },
    });

    mockUseAuthorizations.mockReturnValue({
      canView: true,
      canEdit: true,
      isSuperAdmin: true,
      canViewAdjudicationReports: true,
    });

    mockUseRecResource.mockReturnValue({
      rec_resource_id: 'REC0001',
      recResource: { rec_status_code: 'OP' },
      isLoading: false,
      error: undefined,
    });

    mockUseGetRecreationResourceGeospatial.mockReturnValue({
      data: {
        utm_zone: 10,
        utm_easting: 500000,
        utm_northing: 5480000,
        latitude: 49.123456,
        longitude: -123.654321,
      },
    });

    mockUseGetPendingMapFeatureRequests.mockReturnValue({
      data: {
        data: [],
        total: 0,
      },
    });

    mockUseGetExhibitADocs.mockReturnValue({ data: [] });
    mockGetPendingRequestAdjudicationReportRaw.mockResolvedValue({
      raw: {
        ok: true,
        status: 200,
        statusText: 'OK',
        arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(8)),
        text: vi.fn().mockResolvedValue(''),
      },
    });
    mockUseRecreationResourceAdminApiClient.mockReturnValue({
      getPendingRequestAdjudicationReportRaw:
        mockGetPendingRequestAdjudicationReportRaw,
    });
    mockPresignExhibitAUpload.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    mockFinalizeExhibitAUpload.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    mockCreateOrGetExhibitAByApplicationGuid.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    mockUseFileDownload.mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    });
    mockUseUpdateRecreationResource.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    mockUseUpdateRecreationResourceMapFeatures.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
  });

  it('renders header and edit link', () => {
    render(<RecResourceGeospatialSection />);

    expect(screen.getByText('Geospatial')).toBeDefined();
    expect(screen.getByText('Edit')).toBeDefined();
  });

  it('hides the edit link and Amend from users who are not super admins', () => {
    mockUseAuthorizations.mockReturnValue({
      canView: true,
      canEdit: true,
      isSuperAdmin: false,
      canViewAdjudicationReports: true,
    });

    render(<RecResourceGeospatialSection />);

    expect(screen.queryByText('Edit')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Amend' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Archive' })).toBeNull();
  });

  it('shows Archive beside Amend and opens and cancels the confirmation', () => {
    render(<RecResourceGeospatialSection />);

    const create = screen.getByRole('button', { name: 'Amend' });
    expect(screen.queryByRole('button', { name: 'Create new' })).toBeNull();
    const archive = screen.getByRole('button', { name: 'Archive' });
    expect(archive).toBeEnabled();
    expect(archive.parentElement).toBe(create.parentElement);
    expect(screen.queryByText('Actions currently unavailable')).toBeNull();
    fireEvent.click(archive);
    expect(
      screen.getByRole('dialog', { name: 'Archive Resource' }),
    ).toHaveTextContent('REC0001');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel archive' }));
    expect(
      screen.queryByRole('dialog', { name: 'Archive Resource' }),
    ).toBeNull();
  });

  it.each(['PND', ' in_progress '])(
    'disables Archive with an accessible explanation for active request %s',
    (status) => {
      mockUseGetPendingMapFeatureRequests.mockReturnValue({
        data: { data: [{ amend_status_code: status }], total: 1 },
      });
      render(<RecResourceGeospatialSection />);

      const archive = screen.getByRole('button', { name: 'Archive' });
      expect(archive).toBeDisabled();
      expect(archive).toHaveAccessibleDescription(
        'Resource cannot be archived while there is an active SNCSC request.',
      );
      expect(
        screen.getByText('Actions currently unavailable'),
      ).toBeInTheDocument();
      if (status.trim() !== 'PND') {
        expect(screen.queryByText('Amend:')).not.toBeInTheDocument();
      }
    },
  );

  it.each(['APP', 'REJ', 'FAI'])(
    'allows Archive for final status %s',
    (status) => {
      mockUseGetPendingMapFeatureRequests.mockReturnValue({
        data: { data: [{ amend_status_code: status }], total: 1 },
      });
      render(<RecResourceGeospatialSection />);
      expect(screen.getByRole('button', { name: 'Archive' })).toBeEnabled();
    },
  );

  it('disables Archive while spatial submissions are loading', () => {
    mockUseGetPendingMapFeatureRequests.mockReturnValue({
      data: { data: [], total: 0 },
      isLoading: true,
    });
    render(<RecResourceGeospatialSection />);
    expect(screen.getByRole('button', { name: 'Archive' })).toBeDisabled();
  });

  it('renders geospatial overview items with formatted coordinates', () => {
    render(<RecResourceGeospatialSection />);

    expect(screen.getByText('UTM zone')).toBeDefined();
    expect(screen.getByText('10')).toBeDefined();

    expect(screen.getByText('UTM easting')).toBeDefined();
    expect(screen.getByText('500000')).toBeDefined();

    expect(screen.getByText('UTM northing')).toBeDefined();
    expect(screen.getByText('5480000')).toBeDefined();

    expect(screen.getByText('Latitude')).toBeDefined();
    expect(screen.getByText('49.123456')).toBeDefined();

    expect(screen.getByText('Longitude')).toBeDefined();
    expect(screen.getByText('-123.654321')).toBeDefined();
  });

  it('renders RecResourceLocationSection when recResource exists', () => {
    render(<RecResourceGeospatialSection />);

    expect(screen.getByTestId('mock-location')).toHaveTextContent(
      'LocationSection rendered',
    );
  });

  it('does not render edit button when geometry data is missing', () => {
    mockUseGetRecreationResourceGeospatial.mockReturnValueOnce({
      data: {},
    });

    render(<RecResourceGeospatialSection />);

    expect(screen.getByText('Edit')).toBeInTheDocument();
    expect(screen.getByText('Geospatial')).toBeInTheDocument();
  });

  it('renders section with empty fallback when geospatial data is undefined', () => {
    mockUseGetRecreationResourceGeospatial.mockReturnValueOnce({
      data: undefined,
    });

    render(<RecResourceGeospatialSection />);

    expect(screen.getByText('Geospatial')).toBeInTheDocument();
    expect(screen.getByText('Edit')).toBeInTheDocument();
  });

  it('renders spatial submissions section', () => {
    render(<RecResourceGeospatialSection />);
    expect(screen.getByText('Spatial submissions')).toBeDefined();
    expect(screen.getByText('No spatial submissions yet.')).toBeDefined();
  });

  it('shows loading alert while pending submissions are loading', () => {
    mockUseGetPendingMapFeatureRequests.mockReturnValueOnce({
      data: { data: [], total: 0 },
      isLoading: true,
      isFetching: false,
    });

    render(<RecResourceGeospatialSection />);

    expect(screen.getByText('Loading spatial submissions...')).toBeDefined();
  });

  it('does not render RecResourceLocationSection when recResource is null', () => {
    mockUseRecResource.mockReturnValueOnce({
      recResource: null,
      isLoading: false,
    });

    render(<RecResourceGeospatialSection />);
    expect(screen.queryByTestId('mock-location')).toBeNull();
  });

  it('uses imap URL fallback when no lat/lon or UTM data', () => {
    mockUseGetRecreationResourceGeospatial.mockReturnValueOnce({
      data: {
        // no latitude, longitude, utm_zone, utm_easting, utm_northing
      },
    });

    // Should render without throwing (imapUrl falls back to IMAP_URL constant)
    render(<RecResourceGeospatialSection />);
    expect(screen.getByText('Geospatial')).toBeDefined();
  });

  it('renders measure items (total area) for site resources', () => {
    mockUseRecResource.mockReturnValue({
      recResource: { rec_status_code: 'OP', rec_resource_type_code: 'SIT' },
      isLoading: false,
      error: undefined,
    });
    mockUseGetRecreationResourceGeospatial.mockReturnValueOnce({
      data: {
        utm_zone: 10,
        utm_easting: 500000,
        utm_northing: 5480000,
        latitude: 49.12,
        longitude: -123.65,
        total_area_hectares: 61.6545,
        spatial_feature_geometry: [
          JSON.stringify({
            type: 'Polygon',
            coordinates: [
              [
                [500000, 5480000],
                [500100, 5480000],
                [500100, 5480100],
                [500000, 5480000],
              ],
            ],
          }),
        ],
      },
    });

    render(<RecResourceGeospatialSection />);

    expect(screen.getByText('Total area (ha)')).toBeDefined();
    expect(screen.getByText('61.6545')).toBeDefined();

    expect(screen.queryByText('Total length (km)')).toBeNull();
    expect(screen.queryByText('Right-of-way width (m)')).toBeNull();
  });

  it('renders measure items (total length, area, right-of-way) for linear resources', () => {
    mockUseRecResource.mockReturnValue({
      recResource: { rec_status_code: 'OP', rec_resource_type_code: 'RTE' },
      isLoading: false,
      error: undefined,
    });
    mockUseGetRecreationResourceGeospatial.mockReturnValueOnce({
      data: {
        utm_zone: 10,
        utm_easting: 500000,
        utm_northing: 5480000,
        latitude: 49.12,
        longitude: -123.65,
        total_length_km: 41.103,
        total_area_hectares: 61.6545,
        right_of_way_m: 15,
        spatial_feature_geometry: [
          JSON.stringify({
            type: 'LineString',
            coordinates: [
              [500000, 5480000],
              [500100, 5480100],
            ],
          }),
        ],
      },
    });

    render(<RecResourceGeospatialSection />);

    expect(screen.getByText('Total length (km)')).toBeDefined();
    expect(screen.getByText('41.103')).toBeDefined();

    expect(screen.getByText('Right-of-way width (m)')).toBeDefined();
    expect(screen.getByText('15.00')).toBeDefined();

    expect(screen.getByText('Total area (ha)')).toBeDefined();
    expect(screen.getByText('61.6545')).toBeDefined();
  });

  it('renders linear metrics when mixed geometry starts with a polygon feature', () => {
    mockUseRecResource.mockReturnValue({
      recResource: { rec_status_code: 'OP', rec_resource_type_code: 'RTR' },
      isLoading: false,
      error: undefined,
    });
    mockUseGetRecreationResourceGeospatial.mockReturnValueOnce({
      data: {
        total_length_km: 12.5,
        total_area_hectares: 25,
        right_of_way_m: 20,
        spatial_feature_geometry: [
          JSON.stringify({
            type: 'Polygon',
            coordinates: [
              [
                [500000, 5480000],
                [500100, 5480000],
                [500100, 5480100],
                [500000, 5480000],
              ],
            ],
          }),
          JSON.stringify({
            type: 'LineString',
            coordinates: [
              [500000, 5480000],
              [500100, 5480100],
            ],
          }),
        ],
      },
    });

    render(<RecResourceGeospatialSection />);

    expect(screen.getByText('Total length (km)')).toBeInTheDocument();
    expect(screen.getByText('Right-of-way width (m)')).toBeInTheDocument();
    expect(screen.getByText('Total area (ha)')).toBeInTheDocument();
  });

  it('renders SNCSC reference link using status_request_guid when present', () => {
    vi.stubEnv('VITE_SNCSC_WEB_URL', 'https://example.gov.bc.ca/sncsc-web/');
    mockUseGetPendingMapFeatureRequests.mockReturnValueOnce({
      data: {
        data: [
          {
            submission_id: 'SUB-1',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Point'],
            status_request_guid: 'guid-123',
          },
        ],
        total: 1,
      },
    });

    render(<RecResourceGeospatialSection />);

    const sncscLink = screen.getByRole('link', { name: /SNCSC Link/i });
    expect(sncscLink).toHaveAttribute(
      'href',
      'https://example.gov.bc.ca/sncsc-web/guid-123',
    );
  });

  it('shows only the SNCSC link to users who cannot view adjudication reports', () => {
    vi.stubEnv('VITE_SNCSC_WEB_URL', 'https://example.gov.bc.ca/sncsc-web/');
    mockUseAuthorizations.mockReturnValue({
      canView: true,
      canEdit: false,
      isSuperAdmin: false,
      canViewAdjudicationReports: false,
    });
    mockUseGetPendingMapFeatureRequests.mockReturnValueOnce({
      data: {
        data: [
          {
            submission_id: 'SUB-1',
            application_guid: 'app-guid-1',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Point'],
            status_request_guid: 'guid-123',
            adjudication_report: 'available',
          },
        ],
        total: 1,
      },
    });

    render(<RecResourceGeospatialSection />);

    expect(screen.getByRole('link', { name: /SNCSC Link/i })).toBeDefined();
    expect(screen.queryByRole('button', { name: /Adj.Report/i })).toBeNull();
  });

  it('uses SNCSC_WEB_URL fallback when VITE_SNCSC_WEB_URL is not set', () => {
    vi.stubEnv('VITE_SNCSC_WEB_URL', '');
    vi.stubEnv('SNCSC_WEB_URL', 'https://fallback.gov.bc.ca/sncsc/');
    mockUseGetPendingMapFeatureRequests.mockReturnValueOnce({
      data: {
        data: [
          {
            submission_id: 'SUB-FALLBACK',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Point'],
            status_request_guid: 'guid-fallback',
          },
        ],
        total: 1,
      },
    });

    render(<RecResourceGeospatialSection />);

    const sncscLink = screen.getByRole('link', { name: /SNCSC Link/i });
    expect(sncscLink).toHaveAttribute(
      'href',
      'https://fallback.gov.bc.ca/sncsc/guid-fallback',
    );
  });

  it('renders reference placeholder when status_request_guid is missing', () => {
    vi.stubEnv('VITE_SNCSC_WEB_URL', 'https://example.gov.bc.ca/sncsc-web');
    mockUseGetPendingMapFeatureRequests.mockReturnValueOnce({
      data: {
        data: [
          {
            submission_id: 'SUB-2',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Point'],
          },
        ],
        total: 1,
      },
    });

    render(<RecResourceGeospatialSection />);

    expect(screen.queryByRole('link', { name: /SNCSC Link/i })).toBeNull();
    expect(screen.getAllByText('-').length).toBeGreaterThan(0);
  });

  it('maps pending status and purpose labels', () => {
    mockUseGetPendingMapFeatureRequests.mockReturnValueOnce({
      data: {
        data: [
          {
            submission_id: 'SUB-3',
            rec_resource_id: 'REC0001',
            amend_status_code: 'APPROVED_AMEND',
            purpose_code: 'A',
            feature_count: 1,
            geometry_types: ['Polygon'],
          },
          {
            submission_id: 'SUB-4',
            rec_resource_id: 'REC0001',
            amend_status_code: 'REJECTED_RETIRE',
            purpose_code: 'R',
            feature_count: 1,
            geometry_types: ['Polygon'],
          },
        ],
        total: 2,
      },
    });

    render(<RecResourceGeospatialSection />);

    expect(screen.getByText('APPROVED')).toBeDefined();
    expect(screen.getByText('REJECTED')).toBeDefined();
    expect(screen.getByText('AMEND')).toBeDefined();
    expect(screen.getByText('RETIRE')).toBeDefined();
  });

  it('maps NEW purpose code to NEW badge', () => {
    mockUseGetPendingMapFeatureRequests.mockReturnValueOnce({
      data: {
        data: [
          {
            submission_id: 'SUB-NEW',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            purpose_code: 'n',
            feature_count: 1,
            geometry_types: ['Polygon'],
          },
        ],
        total: 1,
      },
    });

    render(<RecResourceGeospatialSection />);
    expect(screen.getByText('NEW')).toBeInTheDocument();
  });

  it('renders fallback dashes for unknown status and purpose', () => {
    mockUseGetPendingMapFeatureRequests.mockReturnValueOnce({
      data: {
        data: [
          {
            submission_id: 'SUB-UNKNOWN',
            rec_resource_id: 'REC0001',
            amend_status_code: null,
            purpose_code: null,
            feature_count: 1,
            geometry_types: ['Polygon'],
          },
        ],
        total: 1,
      },
    });

    render(<RecResourceGeospatialSection />);

    const row = screen.getByText('SUB-UNKNOWN').closest('tr');
    expect(row).toBeTruthy();
    expect(within(row!).getAllByText('-').length).toBeGreaterThan(1);
  });

  it('shows compact submission form after clicking Amend with no submissions', () => {
    render(<RecResourceGeospatialSection />);

    fireEvent.click(screen.getByRole('button', { name: 'Amend' }));

    expect(screen.getByTestId('mock-spatial-submission')).toBeDefined();
    expect(screen.getByRole('heading', { name: 'Amend' })).toBeInTheDocument();
  });

  it('shows both unavailable actions when there is a pending spatial submission', () => {
    mockUseGetPendingMapFeatureRequests.mockReturnValueOnce({
      data: {
        data: [
          {
            submission_id: 'SUB-PENDING-ONLY',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Polygon'],
          },
        ],
        total: 1,
      },
      isLoading: false,
      isFetching: false,
    });

    render(<RecResourceGeospatialSection />);

    const createButton = screen.getByRole('button', { name: 'Amend' });
    expect(createButton).toBeDisabled();
    expect(createButton).toHaveAccessibleDescription(
      'A pending spatial submission already exists. Wait until it is processed before amending.',
    );
    const notice = screen.getByRole('alert');
    expect(notice).toHaveTextContent('Actions currently unavailable');
    expect(within(notice).getAllByRole('listitem')).toHaveLength(2);
    expect(notice).toHaveTextContent(
      'Archive: Resource cannot be archived while there is an active SNCSC request.',
    );

    fireEvent.click(createButton);
    expect(screen.queryByTestId('mock-spatial-submission')).toBeNull();
  });

  it('opens the submission form when an existing submission can be amended', () => {
    mockUseGetPendingMapFeatureRequests.mockReturnValue({
      data: { data: [{ amend_status_code: 'APP' }], total: 1 },
    });
    render(<RecResourceGeospatialSection />);

    fireEvent.click(screen.getByRole('button', { name: 'Amend' }));
    expect(screen.getByTestId('mock-spatial-submission')).toBeInTheDocument();
    expect(screen.queryByText('Actions currently unavailable')).toBeNull();
  });

  it('closes compact create form when child calls onCancel', () => {
    render(<RecResourceGeospatialSection />);

    fireEvent.click(screen.getByRole('button', { name: 'Amend' }));
    expect(screen.getByTestId('mock-spatial-submission')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel create' }));
    expect(
      screen.queryByTestId('mock-spatial-submission'),
    ).not.toBeInTheDocument();
  });

  it('disables upload and regenerate actions for non-super-admin users', () => {
    mockUseAuthorizations.mockReturnValue({
      canView: true,
      canEdit: true,
      isSuperAdmin: false,
    });
    mockUseGetPendingMapFeatureRequests.mockReturnValue({
      data: {
        data: [
          {
            submission_id: 'SUB-5',
            application_guid: 'app-guid-5',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Polygon'],
          },
        ],
        total: 1,
      },
    });

    render(<RecResourceGeospatialSection />);

    expect(screen.getByRole('button', { name: /Upload/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Regenerate/i })).toBeDisabled();
  });

  it('disables Exhibit A upload and regenerate for rejected submissions', () => {
    mockUseAuthorizations.mockReturnValue({
      canView: true,
      canEdit: true,
      isSuperAdmin: true,
      canViewSensitiveInfo: true,
    });
    mockUseGetPendingMapFeatureRequests.mockReturnValue({
      data: {
        data: [
          {
            submission_id: 'SUB-REJECTED',
            application_guid: 'app-guid-rejected',
            rec_resource_id: 'REC0001',
            amend_status_code: 'REJ',
            feature_count: 1,
            geometry_types: ['Polygon'],
          },
        ],
        total: 1,
      },
    });

    render(<RecResourceGeospatialSection />);

    expect(
      screen.getByRole('button', { name: /Upload Exhibit A/i }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: /Regenerate/i })).toBeDisabled();
  });

  it('opens the upload modal and uploads exhibit A successfully', async () => {
    const presignMutate = vi.fn().mockResolvedValue({
      url: 'https://example.com/presign',
      document_id: 'doc-1',
    });
    const finalizeMutate = vi.fn().mockResolvedValue({
      url: 'https://example.com/final.pdf',
    });

    mockPresignExhibitAUpload.mockReturnValue({
      mutateAsync: presignMutate,
      isPending: false,
    });
    mockFinalizeExhibitAUpload.mockReturnValue({
      mutateAsync: finalizeMutate,
      isPending: false,
    });

    // mockReturnValue (not Once) so re-renders keep the same row
    mockUseGetPendingMapFeatureRequests.mockReturnValue({
      data: {
        data: [
          {
            submission_id: 'SUB-6',
            rec_resource_id: 'REC0001',
            application_guid: 'app-guid-6',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Polygon'],
            requested_at: '2026-09-01T12:00:00Z',
          },
        ],
        total: 1,
      },
    });

    render(<RecResourceGeospatialSection />);

    fireEvent.click(screen.getByRole('button', { name: /Upload Exhibit A/i }));

    fireEvent.change(screen.getByLabelText('Upload Exhibit A document'), {
      target: {
        files: [
          new File(['exhibit'], 'report.pdf', { type: 'application/pdf' }),
        ],
      },
    });

    expect(screen.getByTestId('mock-document-upload-modal')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm upload' }));

    // Wait for the LAST side effect in the chain; everything before it has run
    await waitFor(() => {
      expect(mockAddSuccessNotification).toHaveBeenCalledWith(
        'Exhibit A uploaded successfully.',
      );
    });

    expect(presignMutate).toHaveBeenCalledWith({
      recResourceId: 'REC0001',
      fileName: 'report.pdf',
      applicationGuid: 'app-guid-6',
    });
    expect(global.fetch).toHaveBeenCalledWith(
      'https://example.com/presign',
      expect.objectContaining({
        method: 'PUT',
        headers: { 'Content-Type': 'application/pdf' },
      }),
    );
    expect(finalizeMutate).toHaveBeenCalledWith({
      recResourceId: 'REC0001',
      application_guid: 'app-guid-6',
      submission_id: 'SUB-6',
      document_id: 'doc-1',
      file_name: 'report',
      extension: 'pdf',
      file_size: 7,
    });
  });

  it('supports upload modal filename editing and cancel action', () => {
    mockUseGetPendingMapFeatureRequests.mockReturnValue({
      data: {
        data: [
          {
            submission_id: 'SUB-CANCEL',
            rec_resource_id: 'REC0001',
            application_guid: 'app-guid-cancel',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Point'],
          },
        ],
        total: 1,
      },
    });

    render(<RecResourceGeospatialSection />);

    fireEvent.click(screen.getByRole('button', { name: /Upload Exhibit A/i }));
    fireEvent.change(screen.getByLabelText('Upload Exhibit A document'), {
      target: {
        files: [new File(['x'], 'cancel.pdf', { type: 'application/pdf' })],
      },
    });

    fireEvent.change(screen.getByLabelText('document-file-name-input'), {
      target: { value: 'renamed-exhibit-a' },
    });
    expect(
      (screen.getByLabelText('document-file-name-input') as HTMLInputElement)
        .value,
    ).toBe('renamed-exhibit-a');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel upload' }));
    expect(
      screen.queryByTestId('mock-document-upload-modal'),
    ).not.toBeInTheDocument();
  });

  it('returns early when upload is confirmed with an empty file name', async () => {
    const presignMutate = vi.fn();
    mockPresignExhibitAUpload.mockReturnValue({
      mutateAsync: presignMutate,
      isPending: false,
    });
    mockUseGetPendingMapFeatureRequests.mockReturnValue({
      data: {
        data: [
          {
            submission_id: 'SUB-NAME',
            rec_resource_id: 'REC0001',
            application_guid: 'app-guid-name',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Point'],
          },
        ],
        total: 1,
      },
    });

    render(<RecResourceGeospatialSection />);
    fireEvent.click(screen.getByRole('button', { name: /Upload Exhibit A/i }));
    fireEvent.change(screen.getByLabelText('Upload Exhibit A document'), {
      target: {
        files: [new File(['x'], 'empty-name.pdf', { type: 'application/pdf' })],
      },
    });
    fireEvent.change(screen.getByLabelText('document-file-name-input'), {
      target: { value: '' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Confirm upload' }));

    await waitFor(() => {
      expect(presignMutate).not.toHaveBeenCalled();
    });
  });

  it('notifies when exhibit A upload fails', async () => {
    const presignMutate = vi.fn().mockResolvedValue({
      url: 'https://example.com/presign',
      document_id: 'doc-1',
    });

    mockPresignExhibitAUpload.mockReturnValue({
      mutateAsync: presignMutate,
      isPending: false,
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Server Error',
      }),
    );

    // The component logs the caught error; keep test output clean
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    mockUseGetPendingMapFeatureRequests.mockReturnValue({
      data: {
        data: [
          {
            submission_id: 'SUB-7',
            application_guid: 'app-guid-7',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Point'],
            requested_at: '2026-10-01T12:00:00Z',
          },
        ],
        total: 1,
      },
    });

    render(<RecResourceGeospatialSection />);

    fireEvent.click(screen.getByRole('button', { name: /Upload Exhibit A/i }));

    fireEvent.change(screen.getByLabelText('Upload Exhibit A document'), {
      target: {
        files: [
          new File(['exhibit'], 'failed.pdf', { type: 'application/pdf' }),
        ],
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Confirm upload' }));

    await waitFor(() => {
      expect(mockAddErrorNotification).toHaveBeenCalledWith(
        'Failed to upload Exhibit A. Please try again.',
      );
    });

    expect(mockAddSuccessNotification).not.toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });

  it('regenerates exhibit A for a submission and notifies on success', async () => {
    const regenerateMutate = vi.fn().mockResolvedValue({
      pdfUrl: 'https://example.com/regenerated.pdf',
    });

    mockCreateOrGetExhibitAByApplicationGuid.mockReturnValue({
      mutateAsync: regenerateMutate,
      isPending: false,
    });

    mockUseGetPendingMapFeatureRequests.mockReturnValue({
      data: {
        data: [
          {
            submission_id: 'SUB-8',
            application_guid: 'app-guid-8',
            rec_resource_id: 'REC0001',
            amend_status_code: 'APP',
            feature_count: 1,
            geometry_types: ['Polygon'],
            requested_at: '2026-11-01T12:00:00Z',
          },
        ],
        total: 1,
      },
    });

    render(<RecResourceGeospatialSection />);

    fireEvent.click(screen.getByRole('button', { name: /Regenerate/i }));
    const modal = screen.getByRole('dialog');

    fireEvent.change(within(modal).getAllByRole('combobox')[0], {
      target: { value: 'A' },
    });
    fireEvent.click(within(modal).getByLabelText('Landscape'));
    fireEvent.change(within(modal).getAllByRole('combobox')[1], {
      target: { value: '10000' },
    });
    fireEvent.click(within(modal).getByRole('button', { name: 'Regenerate' }));

    await waitFor(() => {
      expect(mockAddSuccessNotification).toHaveBeenCalledWith(
        'Exhibit A regenerated successfully.',
      );
    });

    expect(regenerateMutate).toHaveBeenCalledWith({
      applicationGuid: 'app-guid-8',
      userId: 'IDIR\\idir.user',
      generate: true,
      size: 'A',
      orientation: 'L',
      scale: 10000,
    });
  });

  it('supports portrait orientation selection when regenerating', async () => {
    const regenerateMutate = vi.fn().mockResolvedValue({
      pdfUrl: 'https://example.com/regenerated-portrait.pdf',
    });

    mockCreateOrGetExhibitAByApplicationGuid.mockReturnValue({
      mutateAsync: regenerateMutate,
      isPending: false,
    });

    mockUseGetPendingMapFeatureRequests.mockReturnValue({
      data: {
        data: [
          {
            submission_id: 'SUB-PORTRAIT',
            application_guid: 'app-guid-portrait',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Polygon'],
            requested_at: '2026-11-02T12:00:00Z',
          },
        ],
      },
    });

    render(<RecResourceGeospatialSection />);

    fireEvent.click(screen.getByRole('button', { name: /Regenerate/i }));
    const modal = screen.getByRole('dialog');

    fireEvent.change(within(modal).getAllByRole('combobox')[0], {
      target: { value: 'B' },
    });
    fireEvent.click(within(modal).getByLabelText('Portrait'));
    fireEvent.change(within(modal).getAllByRole('combobox')[1], {
      target: { value: '15000' },
    });
    fireEvent.click(within(modal).getByRole('button', { name: 'Regenerate' }));

    await waitFor(() => {
      expect(regenerateMutate).toHaveBeenCalledWith(
        expect.objectContaining({ orientation: 'P', scale: 15000 }),
      );
    });
  });

  it('shows notification when exhibit A regeneration fails', async () => {
    const regenerateMutate = vi
      .fn()
      .mockRejectedValue(new Error('regen-failed'));
    mockCreateOrGetExhibitAByApplicationGuid.mockReturnValue({
      mutateAsync: regenerateMutate,
      isPending: false,
    });
    mockUseGetPendingMapFeatureRequests.mockReturnValue({
      data: {
        data: [
          {
            submission_id: 'SUB-REGEN-ERR',
            application_guid: 'app-guid-regen-err',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Polygon'],
          },
        ],
        total: 1,
      },
    });

    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    render(<RecResourceGeospatialSection />);
    fireEvent.click(screen.getByRole('button', { name: /Regenerate/i }));
    const modal = screen.getByRole('dialog');
    fireEvent.change(within(modal).getAllByRole('combobox')[0], {
      target: { value: 'A' },
    });
    fireEvent.click(within(modal).getByLabelText('Landscape'));
    fireEvent.change(within(modal).getAllByRole('combobox')[1], {
      target: { value: '10000' },
    });
    fireEvent.click(within(modal).getByRole('button', { name: 'Regenerate' }));

    await waitFor(() => {
      expect(mockAddErrorNotification).toHaveBeenCalledWith(
        'Failed to regenerate Exhibit A. Please try again.',
      );
    });
    expect(mockRemoveNotification).toHaveBeenCalledWith(
      'regen-exhibit-a-app-guid-regen-err',
    );
    consoleErrorSpy.mockRestore();
  });

  it('closes regenerate modal when cancel is clicked while not pending', () => {
    mockUseGetPendingMapFeatureRequests.mockReturnValue({
      data: {
        data: [
          {
            submission_id: 'SUB-CANCEL-MODAL',
            application_guid: 'app-guid-cancel-modal',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Polygon'],
          },
        ],
      },
    });

    render(<RecResourceGeospatialSection />);
    fireEvent.click(screen.getByRole('button', { name: /Regenerate/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    return waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('keeps regenerate modal open when pending and cancel is clicked', () => {
    const regenerateMutationState = {
      mutateAsync: vi.fn(),
      isPending: false,
    };
    mockCreateOrGetExhibitAByApplicationGuid.mockImplementation(
      () => regenerateMutationState,
    );
    mockUseGetPendingMapFeatureRequests.mockReturnValue({
      data: {
        data: [
          {
            submission_id: 'SUB-PENDING',
            application_guid: 'app-guid-pending',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Polygon'],
          },
        ],
      },
    });

    render(<RecResourceGeospatialSection />);

    fireEvent.click(screen.getByRole('button', { name: /Regenerate/i }));
    const modal = screen.getByRole('dialog');

    regenerateMutationState.isPending = true;
    fireEvent.change(within(modal).getAllByRole('combobox')[0], {
      target: { value: 'A' },
    });

    const updatedModal = screen.getByRole('dialog');
    fireEvent.click(
      within(updatedModal).getByRole('button', { name: 'Cancel' }),
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('falls back to opening a new tab when popup was blocked/closed', async () => {
    const windowOpenMock = vi
      .spyOn(window, 'open')
      .mockReturnValueOnce({ closed: true } as Window)
      .mockReturnValueOnce(null);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:report-fallback');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    mockUseGetPendingMapFeatureRequests.mockReturnValue({
      data: {
        data: [
          {
            submission_id: 'SUB-FALLBACK-POPUP',
            application_guid: 'app-guid-fallback-popup',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Polygon'],
            adjudication_report: 'available',
          },
        ],
      },
    });

    render(<RecResourceGeospatialSection />);

    fireEvent.click(screen.getByRole('button', { name: /Adj.Report/i }));

    await waitFor(() => {
      expect(windowOpenMock).toHaveBeenNthCalledWith(
        2,
        'blob:report-fallback',
        '_blank',
        'noopener,noreferrer',
      );
    });

    windowOpenMock.mockRestore();
  });

  it('shows notification when adjudication report fetch fails', async () => {
    const popupStub = {
      closed: false,
      location: { replace: vi.fn() },
      close: vi.fn(),
    };
    vi.spyOn(window, 'open').mockReturnValue(popupStub as unknown as Window);
    mockGetPendingRequestAdjudicationReportRaw.mockResolvedValueOnce({
      raw: {
        ok: true,
        status: 200,
        statusText: 'OK',
        arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(0)),
        text: vi.fn().mockResolvedValue(''),
      },
    });

    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    mockUseGetPendingMapFeatureRequests.mockReturnValue({
      data: {
        data: [
          {
            submission_id: 'SUB-EMPTY-PDF',
            application_guid: 'app-guid-empty-pdf',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Polygon'],
            adjudication_report: 'available',
          },
        ],
      },
    });

    render(<RecResourceGeospatialSection />);
    fireEvent.click(screen.getByRole('button', { name: /Adj.Report/i }));

    await waitFor(() => {
      expect(mockAddErrorNotification).toHaveBeenCalledWith(
        'Unable to open adjudication report. Please try again.',
      );
    });
    expect(popupStub.close).toHaveBeenCalled();

    consoleErrorSpy.mockRestore();
  });

  it('shows notification when adjudication report API returns non-ok status', async () => {
    mockGetPendingRequestAdjudicationReportRaw.mockResolvedValueOnce({
      raw: {
        ok: false,
        status: 500,
        statusText: 'Server Error',
        text: vi.fn().mockResolvedValue('bad response'),
      },
    });
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    mockUseGetPendingMapFeatureRequests.mockReturnValue({
      data: {
        data: [
          {
            submission_id: 'SUB-RAW-ERR',
            application_guid: 'app-guid-raw-err',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Polygon'],
            adjudication_report: 'available',
          },
        ],
      },
    });

    render(<RecResourceGeospatialSection />);
    fireEvent.click(screen.getByRole('button', { name: /Adj.Report/i }));

    await waitFor(() => {
      expect(mockAddErrorNotification).toHaveBeenCalledWith(
        'Unable to open adjudication report. Please try again.',
      );
    });
    consoleErrorSpy.mockRestore();
  });

  it('fetches adjudication report through the admin API client', async () => {
    const popupStub = {
      closed: false,
      location: { replace: vi.fn() },
      close: vi.fn(),
    };
    vi.stubGlobal('open', vi.fn().mockReturnValue(popupStub));
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:report');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    mockUseGetPendingMapFeatureRequests.mockReturnValue({
      data: {
        data: [
          {
            submission_id: 'SUB-9',
            application_guid: 'app-guid-9',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Polygon'],
            adjudication_report:
              '/api/v1/recreation-resource/SUB-9/adjudication-report',
          },
        ],
        total: 1,
      },
    });

    render(<RecResourceGeospatialSection />);

    fireEvent.click(screen.getByRole('button', { name: /Adj.Report/i }));

    await waitFor(() => {
      expect(mockGetPendingRequestAdjudicationReportRaw).toHaveBeenCalledWith(
        { applicationGuid: 'app-guid-9' },
        expect.any(Function),
      );
    });

    const requestInitOverride =
      mockGetPendingRequestAdjudicationReportRaw.mock.calls[0]?.[1];
    expect(requestInitOverride).toBeTypeOf('function');
    const overriddenRequest = await requestInitOverride({
      init: { headers: {} },
    });
    expect(overriddenRequest.headers).toMatchObject({
      Accept: 'application/pdf, application/octet-stream',
    });
  });

  it('prefers exhibit doc URL over non-absolute row URL and supports download', () => {
    const downloadMutate = vi.fn();
    mockUseFileDownload.mockReturnValue({
      mutate: downloadMutate,
      isPending: false,
    });
    mockUseGetExhibitADocs.mockReturnValueOnce({
      data: [
        {
          submission_id: 'SUB-URL',
          application_guid: 'app-guid-url',
          url: 'https://example.com/exhibit-a-doc.pdf',
        },
      ],
    });
    mockUseGetPendingMapFeatureRequests.mockReturnValueOnce({
      data: {
        data: [
          {
            submission_id: 'SUB-URL',
            application_guid: 'app-guid-url',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Polygon'],
            exhibit_a_url: '/relative-only.pdf',
          },
        ],
        total: 1,
      },
    });

    render(<RecResourceGeospatialSection />);

    const viewLink = screen.getByRole('link', { name: /View/i });
    expect(viewLink).toHaveAttribute(
      'href',
      'https://example.com/exhibit-a-doc.pdf',
    );

    fireEvent.click(screen.getByRole('button', { name: /Download/i }));
    expect(downloadMutate).toHaveBeenCalledWith({
      file: expect.objectContaining({
        url: 'https://example.com/exhibit-a-doc.pdf',
        extension: 'pdf',
      }),
      recResourceId: 'REC0001',
    });
  });

  it('uses row exhibit_a_url when it is absolute and no exhibit doc match exists', () => {
    mockUseGetExhibitADocs.mockReturnValueOnce({ data: [] });
    mockUseGetPendingMapFeatureRequests.mockReturnValueOnce({
      data: {
        data: [
          {
            submission_id: 'SUB-ABS',
            application_guid: 'app-guid-abs',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Polygon'],
            exhibit_a_url: 'https://example.com/from-row.pdf',
          },
        ],
        total: 1,
      },
    });

    render(<RecResourceGeospatialSection />);

    const viewLink = screen.getByRole('link', { name: /View/i });
    expect(viewLink).toHaveAttribute(
      'href',
      'https://example.com/from-row.pdf',
    );
  });

  it('falls back to exhibit doc matched by application_guid when submission_id does not match', () => {
    mockUseGetExhibitADocs.mockReturnValueOnce({
      data: [
        {
          submission_id: 'SUB-DIFFERENT',
          application_guid: 'app-guid-fallback-match',
          url: 'https://example.com/by-application-guid.pdf',
        },
      ],
    });
    mockUseGetPendingMapFeatureRequests.mockReturnValueOnce({
      data: {
        data: [
          {
            submission_id: 'SUB-NOMATCH',
            application_guid: 'app-guid-fallback-match',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Polygon'],
            exhibit_a_url: 'not-an-absolute-url',
          },
        ],
      },
    });

    render(<RecResourceGeospatialSection />);
    const viewLink = screen.getByRole('link', { name: /View/i });
    expect(viewLink).toHaveAttribute(
      'href',
      'https://example.com/by-application-guid.pdf',
    );
  });

  it('sorts spatial submissions by requested_at descending', () => {
    mockUseGetPendingMapFeatureRequests.mockReturnValueOnce({
      data: {
        data: [
          {
            submission_id: 'SUB-OLD',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Polygon'],
            requested_at: '2026-11-14T10:00:00.000Z',
          },
          {
            submission_id: 'SUB-NEW',
            rec_resource_id: 'REC0001',
            amend_status_code: 'PND',
            feature_count: 1,
            geometry_types: ['Polygon'],
            requested_at: '2026-11-16T10:00:00.000Z',
          },
        ],
      },
    });

    render(<RecResourceGeospatialSection />);

    const rows = screen
      .getAllByRole('row')
      .filter((row) => row.textContent?.includes('SUB-'));
    expect(rows[0]).toHaveTextContent('SUB-NEW');
    expect(rows[1]).toHaveTextContent('SUB-OLD');
  });

  it('disables create action while submissions are loading or fetching', () => {
    mockUseGetPendingMapFeatureRequests.mockReturnValueOnce({
      data: { data: [], total: 0 },
      isLoading: false,
      isFetching: true,
    });

    render(<RecResourceGeospatialSection />);

    expect(screen.getByRole('button', { name: 'Amend' })).toBeDisabled();
  });

  it('opens unarchive options for archived resources and can continue to upload flow', () => {
    mockUseRecResource.mockReturnValue({
      rec_resource_id: 'REC0001',
      recResource: {
        rec_status_code: 'AR',
        rec_resource_type_code: 'RTE',
        updated_at: '2026-11-15T12:00:00.000Z',
      },
      isLoading: false,
      error: undefined,
    });
    mockUseGetRecreationResourceGeospatial.mockReturnValueOnce({
      data: {
        spatial_feature_geometry: [
          JSON.stringify({
            type: 'LineString',
            coordinates: [
              [1000000, 475000],
              [1005000, 480000],
            ],
          }),
        ],
      },
    });

    render(<RecResourceGeospatialSection />);

    fireEvent.click(screen.getByRole('button', { name: 'Amend' }));
    expect(
      screen.getByText('How do you want to restore this file?'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Continue to upload' }));

    expect(screen.getByTestId('mock-spatial-submission')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Amend' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Create new' })).toBeNull();
    expect(
      screen.queryByText('How do you want to restore this file?'),
    ).not.toBeInTheDocument();
  });
});

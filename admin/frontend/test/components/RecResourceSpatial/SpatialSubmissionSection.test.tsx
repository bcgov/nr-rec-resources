import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SpatialSubmissionSection } from '@/components/RecResourceSpatial/SpatialSubmissionSection';
import { useGetRecreationResourceOptions } from '@/services/hooks/recreation-resource-admin/useGetRecreationResourceOptions';
import { useCreateRecreationResourceMapFeatures } from '@/services/hooks/recreation-resource-admin/useCreateRecreationResourceMapFeatures';
import { useUpdateRecreationResourceMapFeatures } from '@/services/hooks/recreation-resource-admin/useUpdateRecreationResourceMapFeatures';
import { GetOptionsByTypesTypesEnum } from '@/services/recreation-resource-admin/apis/RecreationResourcesApi';

const {
  mockValidateGeometry,
  mockReadSpatialFile,
  mockCreateMapFeatures,
  mockUpdateMapFeatures,
  mockGetFeatureAreaHectares,
  mockExtractSectionIdDetails,
  mockPrepareFeatureCollectionForSectionEditing,
  mockUpdateFeatureSectionId,
} = vi.hoisted(() => ({
  mockValidateGeometry: vi.fn((featureCollection, options) => {
    const geometryType = featureCollection?.features?.[0]?.geometry?.type;
    if (
      options?.expectedGeometryType &&
      geometryType !== options.expectedGeometryType
    ) {
      return [
        {
          type: 'GEOMETRY',
          severity: 'ERROR',
          message: `Feature #1 geometry type (${geometryType}) does not match expected ${options.expectedGeometryType}.`,
        },
      ];
    }
    return [];
  }),
  mockCreateMapFeatures: vi.fn(async () => ({
    rec_resource_id: 'REC123',
    spatial_feature_geometry: ['{"type":"Polygon","coordinates":[]}'],
    site_point_geometry: undefined,
    utm_zone: null,
    utm_easting: null,
    utm_northing: null,
    latitude: null,
    longitude: null,
  })),
  mockUpdateMapFeatures: vi.fn(async (_payload: any) => ({
    rec_resource_id: 'REC123',
    spatial_feature_geometry: ['{"type":"Polygon","coordinates":[]}'],
    site_point_geometry: undefined,
    utm_zone: null,
    utm_easting: null,
    utm_northing: null,
    latitude: null,
    longitude: null,
  })),
  mockGetFeatureAreaHectares: vi.fn((feature: any) => {
    const objectId = feature?.properties?.OBJECTID;
    return objectId === 1 ? 1.1 : objectId === 2 ? 2.2 : undefined;
  }),
  mockReadSpatialFile: vi.fn(async (input: File | File[] | FileList) => {
    const files = input instanceof File ? [input] : Array.from(input);
    const hasShpUpload = files.some((file) =>
      file.name.toLowerCase().endsWith('.shp'),
    );

    if (!hasShpUpload) {
      throw new Error(
        'Only .zip or .shp uploads are supported in this workflow.',
      );
    }

    return {
      type: 'FeatureCollection',
      crs: { type: 'name', properties: { name: 'EPSG:3005' } },
      features: [
        {
          type: 'Feature',
          properties: {
            OBJECTID: 1,
            DISTRICT: 'DNC',
            section_id: 'River Way South',
          },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [1210000, 475000],
                [1215000, 475000],
                [1215000, 480000],
                [1210000, 480000],
                [1210000, 475000],
              ],
            ],
          },
        },
        {
          type: 'Feature',
          properties: {
            OBJECTID: 2,
            DISTRICT: 'DNC',
            section_id: 'North Loop 1',
          },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [1216000, 475000],
                [1220000, 475000],
                [1220000, 480000],
                [1216000, 480000],
                [1216000, 475000],
              ],
            ],
          },
        },
      ],
    };
  }),
  mockExtractSectionIdDetails: vi.fn((featureCollection: any) => {
    const features = featureCollection?.features ?? [];
    const featureSectionIds = features.map((feature: any, index: number) => ({
      featureIndex: index + 1,
      sectionId: feature.properties?.section_id?.trim() || null,
      editAction: null,
    }));

    const sectionIds = featureSectionIds
      .map((featureSectionId: any) => featureSectionId.sectionId)
      .filter(Boolean);

    const duplicateIds = sectionIds.filter(
      (sectionId: string, index: number) =>
        sectionIds.indexOf(sectionId) !== index,
    );

    const featuresWithLongSectionIds = featureSectionIds
      .filter(
        (featureSectionId: any) =>
          featureSectionId.sectionId && featureSectionId.sectionId.length > 30,
      )
      .map((featureSectionId: any) => `#${featureSectionId.featureIndex}`);

    const issues: Array<{ type: string; severity: string; message: string }> =
      [];

    if (featuresWithLongSectionIds.length) {
      issues.push({
        type: 'SECTION_ID',
        severity: 'ERROR',
        message: `${featuresWithLongSectionIds.length} feature(s) have a section_id longer than 30 characters: ${featuresWithLongSectionIds.join(', ')}.`,
      });
    }

    if (duplicateIds.length) {
      issues.push({
        type: 'SECTION_ID',
        severity: 'ERROR',
        message: `Duplicate section IDs found: ${duplicateIds.join(', ')}`,
      });
    }

    return {
      fieldName: 'section_id',
      sectionIds,
      featureSectionIds,
      issues,
    };
  }),
  mockPrepareFeatureCollectionForSectionEditing: vi.fn(
    (featureCollection: any) => ({
      featureCollection,
      fieldName: 'section_id',
      sourceFieldName: 'section_id',
    }),
  ),
  mockUpdateFeatureSectionId: vi.fn(
    (
      featureCollection: any,
      featureIndex: number,
      fieldName: string,
      nextSectionId: string,
    ) => ({
      ...featureCollection,
      features: featureCollection.features.map((feature: any, index: number) =>
        index === featureIndex
          ? {
              ...feature,
              properties: {
                ...feature.properties,
                [fieldName]: nextSectionId,
              },
            }
          : feature,
      ),
    }),
  ),
}));

const mockUseAuthContext = vi.fn();
const mockUseGetRecreationResourceOptions = vi.mocked(
  useGetRecreationResourceOptions,
);

vi.mock('@/contexts/AuthContext', () => ({
  useAuthContext: () => mockUseAuthContext(),
}));

vi.mock(
  '@/services/hooks/recreation-resource-admin/useGetRecreationResourceOptions',
  () => ({
    useGetRecreationResourceOptions: vi.fn(),
  }),
);

vi.mock(
  '@/services/hooks/recreation-resource-admin/useCreateRecreationResourceMapFeatures',
  () => ({
    useCreateRecreationResourceMapFeatures: vi.fn(),
  }),
);

vi.mock(
  '@/services/hooks/recreation-resource-admin/useUpdateRecreationResourceMapFeatures',
  () => ({
    useUpdateRecreationResourceMapFeatures: vi.fn(),
  }),
);

vi.mock('@/components/RecResourceSpatial/spatialSubmissionUtils', () => ({
  ACTION_CODES: ['I', 'U'],
  ACCURACY_CODES: ['1', '5', '10', '100', '1000'],
  CAPTURE_METHODS: ['GPS', 'DIGITIZE', 'Ortho', 'Mono'],
  DEFAULT_SECTION_ID_FIELD_NAME: 'section_id',
  DATA_SOURCES: ['AirPhoto', 'TRIM', 'Satellite', 'Survey', 'Unknown'],
  extractSectionIdDetails: mockExtractSectionIdDetails,
  prepareFeatureCollectionForSectionEditing:
    mockPrepareFeatureCollectionForSectionEditing,
  getFeatureAreaHectares: mockGetFeatureAreaHectares,
  validateGeometry: mockValidateGeometry,
  readSpatialFile: mockReadSpatialFile,
  updateFeatureSectionId: mockUpdateFeatureSectionId,
}));

vi.mock('@/components/RecResourceSpatial/SpatialSubmissionMap', () => ({
  SpatialSubmissionMap: vi.fn(
    ({ selectedFeatureIndex, onFeatureSelect }: any) => (
      <div data-testid="spatial-editor-map">
        <span data-testid="selected-feature-index">
          {selectedFeatureIndex ?? 'none'}
        </span>
        <button type="button" onClick={() => onFeatureSelect?.(1)}>
          Select feature 2 from map
        </button>
      </div>
    ),
  ),
}));

describe('SpatialSubmissionSection', () => {
  const mockUseCreateRecreationResourceMapFeatures = vi.mocked(
    useCreateRecreationResourceMapFeatures,
  );

  const mockUseUpdateRecreationResourceMapFeatures = vi.mocked(
    useUpdateRecreationResourceMapFeatures,
  );

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuthContext.mockReturnValue({
      user: {
        email: 'idir.user@gov.bc.ca',
      },
      authService: {
        getUserFullName: () => 'Idir User',
      },
    });
    mockUseGetRecreationResourceOptions.mockReturnValue({
      data: [
        {
          type: GetOptionsByTypesTypesEnum.NaturalDistrict,
          options: [
            {
              id: 'DCC',
              label: 'Chilliwack Natural Resource District',
            },
            {
              id: 'DPG',
              label: 'Prince George Natural Resource District',
            },
          ],
        },
        {
          type: GetOptionsByTypesTypesEnum.District,
          options: [
            {
              id: 'RDCC',
              label: 'Chilliwack Recreation District',
              is_archived: false,
            },
            {
              id: 'OLD',
              label: 'Archived Recreation District',
              is_archived: true,
            },
          ],
        },
        {
          type: GetOptionsByTypesTypesEnum.ResourceType,
          options: [
            {
              id: 'SIT',
              label: 'Site',
            },
            {
              id: 'RTE',
              label: 'Route',
            },
          ],
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    mockUseCreateRecreationResourceMapFeatures.mockReturnValue({
      mutateAsync: mockCreateMapFeatures,
      isPending: false,
    } as any);
    mockUseUpdateRecreationResourceMapFeatures.mockReturnValue({
      mutateAsync: mockUpdateMapFeatures,
      isPending: false,
    } as any);
  });

  it('renders wizard and shows live district options', async () => {
    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        defaultRecreationTypeCode="SIT"
        defaultNaturalResourceDistrict="DCC"
        defaultRecreationDistrict="RDCC"
      />,
    );

    expect(screen.getByText('Spatial submission')).toBeDefined();
    expect(screen.getByLabelText(/recreation type/i)).toBeDefined();
    await waitFor(() => {
      expect(screen.getByLabelText(/recreation type/i)).toHaveValue('SIT');
    });
    expect(screen.getByLabelText('Feature type')).toHaveValue('Polygon');
    expect(screen.getByRole('option', { name: 'Linear' })).toBeDefined();
    expect(screen.getByRole('option', { name: 'Polygon' })).toBeDefined();
    expect(
      screen.getByRole('option', {
        name: 'Chilliwack Natural Resource District (DCC)',
      }),
    ).toBeDefined();
    expect(
      screen.getByRole('option', {
        name: 'Chilliwack Recreation District (RDCC)',
      }),
    ).toBeDefined();
    expect(screen.getByLabelText('Natural resource district')).toHaveValue(
      'DCC',
    );
    expect(screen.getByLabelText('Recreation district')).toHaveValue('RDCC');
    expect(
      screen.queryByRole('option', { name: 'Archived Recreation District' }),
    ).toBeNull();
    expect(screen.getByRole('option', { name: 'Site' })).toBeDefined();
    expect(screen.getByLabelText('REC#')).toHaveAttribute('readonly');
    expect(screen.getByLabelText('Spatial file')).toHaveAttribute('multiple');
    expect(screen.getByLabelText('Spatial file')).toHaveAttribute(
      'accept',
      '.zip,.shp,.dbf,.shx,.prj,.cpg',
    );
    expect(
      screen.getByText(
        'Upload either one .zip shapefile bundle or matching .shp, .dbf, .shx files (optional .prj/.cpg).',
      ),
    ).toBeDefined();
  });

  it('requires revalidation when the selected recreation type changes geometry', async () => {
    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        defaultRecreationTypeCode="SIT"
        defaultNaturalResourceDistrict="DCC"
        defaultRecreationDistrict="RDCC"
        showCreateHeading
      />,
    );

    fireEvent.change(screen.getByLabelText('Spatial file'), {
      target: { files: [new File(['shp'], 'submission.shp')] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Validate' }));
    await waitFor(() =>
      expect(
        screen.getByText('Spatial file validated successfully.'),
      ).toBeDefined(),
    );
    const createButton = screen.getByRole('button', { name: 'Create request' });
    expect(createButton).toBeEnabled();

    fireEvent.change(screen.getByLabelText('Recreation type'), {
      target: { value: 'RTE' },
    });
    expect(screen.getByLabelText('Feature type')).toHaveValue('LineString');
    expect(createButton).toBeDisabled();
    expect(
      screen.queryByText('Spatial file validated successfully.'),
    ).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Validate' }));
    await waitFor(() =>
      expect(
        screen.getByText(/does not match expected LineString/),
      ).toBeDefined(),
    );
    expect(createButton).toBeDisabled();
    expect(mockCreateMapFeatures).not.toHaveBeenCalled();
  });

  it('auto-fills email address and submitter name from the logged-in user', async () => {
    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        defaultRecreationTypeCode="SIT"
        defaultNaturalResourceDistrict="DCC"
        defaultRecreationDistrict="RDCC"
      />,
    );

    await waitFor(() => {
      expect(screen.getByLabelText('Email address')).toHaveValue(
        'idir.user@gov.bc.ca',
      );
      expect(screen.getByLabelText('Submitter name')).toHaveValue('Idir User');
    });
  });

  it('shows missing-file validation message', async () => {
    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        defaultRecreationTypeCode="SIT"
        defaultNaturalResourceDistrict="DCC"
        defaultRecreationDistrict="RDCC"
      />,
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/recreation type/i)).toHaveValue('SIT');
    });
    fireEvent.click(screen.getByText('Validate'));

    await waitFor(() => {
      expect(
        screen.getByText(
          /Please upload a \.zip shapefile bundle or shapefile parts/i,
        ),
      ).toBeDefined();
    });
  });

  it('validates spatial file, allows renaming a selected section, and submits edited section ids', async () => {
    mockReadSpatialFile.mockResolvedValueOnce({
      type: 'FeatureCollection',
      crs: { type: 'name', properties: { name: 'EPSG:3005' } },
      features: [
        {
          type: 'Feature',
          properties: {
            OBJECTID: 1,
            DISTRICT: 'DNC',
            section_id: 'River Way South',
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [1210000, 475000],
              [1215000, 480000],
            ],
          },
        },
        {
          type: 'Feature',
          properties: {
            OBJECTID: 2,
            DISTRICT: 'DNC',
            section_id: 'North Loop 1',
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [1216000, 475000],
              [1220000, 480000],
            ],
          },
        },
      ],
    } as any);

    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        defaultRecreationTypeCode="SIT"
        defaultNaturalResourceDistrict="DCC"
        defaultRecreationDistrict="RDCC"
      />,
    );

    fireEvent.change(screen.getByLabelText(/recreation type/i), {
      target: { value: 'RTE' },
    });
    fireEvent.change(screen.getByLabelText('Feature type'), {
      target: { value: 'LineString' },
    });
    fireEvent.change(screen.getByLabelText('Recreation name'), {
      target: { value: 'Sample Recreation Name' },
    });
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'valid@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Submitter name'), {
      target: { value: 'Valid User' },
    });
    fireEvent.change(screen.getByLabelText('Natural resource district'), {
      target: { value: 'DCC' },
    });
    fireEvent.change(screen.getByLabelText('Recreation district'), {
      target: { value: 'RDCC' },
    });

    const fileInput = screen.getByLabelText('Spatial file') as HTMLInputElement;
    const shpFile = new File(['shp-content'], 'submission.shp', {
      type: 'application/octet-stream',
    });
    fireEvent.change(fileInput, { target: { files: [shpFile] } });

    fireEvent.click(screen.getByText('Validate'));

    await waitFor(() => {
      expect(
        screen.getByText('Spatial file validated successfully.'),
      ).toBeDefined();
    });

    expect(screen.getByText('Sections (2)')).toBeDefined();
    expect(screen.getByDisplayValue('River Way South')).toBeDefined();
    expect(screen.getByTestId('selected-feature-index')).toHaveTextContent('0');

    fireEvent.click(
      screen.getByRole('button', { name: 'Select feature 2 from map' }),
    );
    expect(screen.getByDisplayValue('North Loop 1')).toBeDefined();

    fireEvent.change(screen.getByLabelText('Section ID / name'), {
      target: { value: '  North Loop Renamed  ' },
    });

    expect(screen.getByDisplayValue('North Loop Renamed')).toBeDefined();

    fireEvent.click(
      screen.getByRole('button', { name: 'Select feature 2 from map' }),
    );
    expect(screen.getByDisplayValue('North Loop Renamed')).toBeDefined();

    expect(
      screen.getByRole('button', { name: 'Create request' }),
    ).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Create request' }));

    await waitFor(() => {
      expect(mockCreateMapFeatures).toHaveBeenCalledWith({
        recResourceId: 'REC123',
        recResourceName: 'Sample Recreation Name',
        recreationTypeCode: 'RTE',
        naturalResourceDistrictCode: 'DCC',
        recreationDistrictCode: 'RDCC',
        submittedBy: 'Valid User',
        features: [
          {
            geometry: {
              type: 'LineString',
              coordinates: [
                [1210000, 475000],
                [1215000, 480000],
              ],
            },
            properties: {
              OBJECTID: 1,
              DISTRICT: 'DNC',
              section_id: 'River Way South',
            },
            sectionId: 'River Way South',
            featureAreaHectares: 1.1,
          },
          {
            geometry: {
              type: 'LineString',
              coordinates: [
                [1216000, 475000],
                [1220000, 480000],
              ],
            },
            properties: {
              OBJECTID: 2,
              DISTRICT: 'DNC',
              section_id: 'North Loop Renamed',
            },
            sectionId: 'North Loop Renamed',
            featureAreaHectares: 2.2,
          },
        ],
      });
    });

    expect(screen.getByLabelText('Spatial file')).toBeDisabled();
    expect(screen.getByText('Validate')).toBeDisabled();
    expect(screen.getByText('Create request')).toBeDisabled();

    expect(screen.getByTestId('spatial-editor-map')).toBeDefined();
  });

  it('enforces the section id input max length of 30 characters', async () => {
    mockReadSpatialFile.mockResolvedValueOnce({
      type: 'FeatureCollection',
      crs: { type: 'name', properties: { name: 'EPSG:3005' } },
      features: [
        {
          type: 'Feature',
          properties: {
            OBJECTID: 1,
            DISTRICT: 'DNC',
            section_id: 'River Way South',
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [1210000, 475000],
              [1215000, 480000],
            ],
          },
        },
      ],
    } as any);

    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        defaultRecreationTypeCode="SIT"
        defaultNaturalResourceDistrict="DCC"
        defaultRecreationDistrict="RDCC"
      />,
    );

    fireEvent.change(screen.getByLabelText('Feature type'), {
      target: { value: 'LineString' },
    });

    const fileInput = screen.getByLabelText('Spatial file') as HTMLInputElement;
    const shpFile = new File(['shp-content'], 'submission.shp', {
      type: 'application/octet-stream',
    });
    fireEvent.change(fileInput, { target: { files: [shpFile] } });

    fireEvent.click(screen.getByText('Validate'));

    await waitFor(() => {
      expect(
        screen.getByText('Spatial file validated successfully.'),
      ).toBeDefined();
    });

    expect(screen.getByLabelText('Section ID / name')).toHaveAttribute(
      'maxLength',
      '30',
    );
  });

  it('shows a validation error when a section id is longer than 30 characters', async () => {
    mockReadSpatialFile.mockResolvedValueOnce({
      type: 'FeatureCollection',
      crs: { type: 'name', properties: { name: 'EPSG:3005' } },
      features: [
        {
          type: 'Feature',
          properties: {
            OBJECTID: 1,
            DISTRICT: 'DNC',
            section_id: '1234567890123456789012345678901',
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [1210000, 475000],
              [1215000, 480000],
            ],
          },
        },
      ],
    } as any);

    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        defaultRecreationTypeCode="SIT"
        defaultNaturalResourceDistrict="DCC"
        defaultRecreationDistrict="RDCC"
      />,
    );

    fireEvent.change(screen.getByLabelText('Feature type'), {
      target: { value: 'LineString' },
    });

    const fileInput = screen.getByLabelText('Spatial file') as HTMLInputElement;
    const shpFile = new File(['shp-content'], 'submission.shp', {
      type: 'application/octet-stream',
    });
    fireEvent.change(fileInput, { target: { files: [shpFile] } });

    fireEvent.click(screen.getByText('Validate'));

    await waitFor(() => {
      expect(screen.getByText(/longer than 30 characters/i)).toBeDefined();
    });
  });

  it('validates spatial file, and amends the sessions on edit mode', async () => {
    mockReadSpatialFile.mockResolvedValueOnce({
      type: 'FeatureCollection',
      crs: { type: 'name', properties: { name: 'EPSG:3005' } },
      features: [
        {
          type: 'Feature',
          properties: {
            OBJECTID: 1,
            DISTRICT: 'DNC',
            section_id: 'River Way South',
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [1210000, 475000],
              [1215000, 480000],
            ],
          },
        },
        {
          type: 'Feature',
          properties: {
            OBJECTID: 2,
            DISTRICT: 'DNC',
            section_id: 'North Loop 1',
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [1216000, 475000],
              [1220000, 480000],
            ],
          },
        },
      ],
    } as any);

    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        defaultRecreationTypeCode="SIT"
        defaultNaturalResourceDistrict="DCC"
        defaultRecreationDistrict="RDCC"
        editMode={true}
        existingSectionIds={[]}
      />,
    );

    fireEvent.change(screen.getByLabelText(/recreation type/i), {
      target: { value: 'RTE' },
    });
    fireEvent.change(screen.getByLabelText('Feature type'), {
      target: { value: 'LineString' },
    });
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'valid@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Submitter name'), {
      target: { value: 'Valid User' },
    });

    const fileInput = screen.getByLabelText('Spatial file') as HTMLInputElement;
    const shpFile = new File(['shp-content'], 'submission.shp', {
      type: 'application/octet-stream',
    });
    fireEvent.change(fileInput, { target: { files: [shpFile] } });

    fireEvent.click(screen.getByText('Validate'));

    await waitFor(() => {
      expect(
        screen.getByText('Spatial file validated successfully.'),
      ).toBeDefined();
    });

    expect(screen.getByText('Sections (2)')).toBeDefined();
    expect(screen.getByTestId('selected-feature-index')).toHaveTextContent('0');

    fireEvent.click(
      screen.getByRole('button', { name: 'Select feature 2 from map' }),
    );
    expect(screen.getByDisplayValue('North Loop 1')).toBeDefined();

    fireEvent.change(screen.getByLabelText('Section ID / name'), {
      target: { value: 'North Loop Renamed' },
    });

    expect(screen.getByDisplayValue('North Loop Renamed')).toBeDefined();

    fireEvent.click(
      screen.getByRole('button', { name: 'Select feature 2 from map' }),
    );
    expect(screen.getByDisplayValue('North Loop Renamed')).toBeDefined();

    expect(
      screen.getByRole('button', { name: 'Create request' }),
    ).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Create request' }));

    await waitFor(() => {
      expect(mockUpdateMapFeatures).toHaveBeenCalled();
    });

    expect(screen.getByTestId('spatial-editor-map')).toBeDefined();
  });

  it('replaces the selected shapefile when a new one is chosen', async () => {
    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        defaultRecreationTypeCode="SIT"
        defaultNaturalResourceDistrict="DCC"
        defaultRecreationDistrict="RDCC"
      />,
    );

    const fileInput = screen.getByLabelText('Spatial file') as HTMLInputElement;
    const shpFile = new File(['shp-content'], 'submission-one.shp', {
      type: 'application/octet-stream',
    });
    const replacementShpFile = new File(['shp-content'], 'submission-two.shp', {
      type: 'application/octet-stream',
    });

    fireEvent.change(fileInput, { target: { files: [shpFile] } });
    expect(fileInput.files?.[0]?.name).toBe('submission-one.shp');
    fireEvent.change(fileInput, { target: { files: [replacementShpFile] } });

    expect(fileInput.files?.[0]?.name).toBe('submission-two.shp');
  });

  it('clears and removes selected files from the upload list', () => {
    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        defaultRecreationTypeCode="SIT"
        defaultNaturalResourceDistrict="DCC"
        defaultRecreationDistrict="RDCC"
      />,
    );

    const fileInput = screen.getByLabelText('Spatial file') as HTMLInputElement;
    const shpFile = new File(['shp-content'], 'submission.shp', {
      type: 'application/octet-stream',
    });
    const dbfFile = new File(['dbf-content'], 'submission.dbf', {
      type: 'application/octet-stream',
    });

    fireEvent.change(fileInput, { target: { files: [shpFile, dbfFile] } });
    expect(screen.getByText('submission.shp')).toBeDefined();
    expect(screen.getByText('submission.dbf')).toBeDefined();

    fireEvent.click(
      screen.getByRole('button', { name: 'Remove submission.dbf' }),
    );
    expect(screen.queryByText('submission.dbf')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(screen.queryByText('submission.shp')).toBeNull();
  });

  it('creates edit payload grouped by NEW, AMEND, and RETIRE actions', async () => {
    mockReadSpatialFile.mockResolvedValueOnce({
      type: 'FeatureCollection',
      crs: { type: 'name', properties: { name: 'EPSG:3005' } },
      features: [
        {
          type: 'Feature',
          properties: {
            OBJECTID: 1,
            DISTRICT: 'DNC',
            section_id: 'River Way South',
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [1210000, 475000],
              [1215000, 480000],
            ],
          },
        },
        {
          type: 'Feature',
          properties: {
            OBJECTID: 2,
            DISTRICT: 'DNC',
            section_id: 'North Loop 1',
          },
          geometry: {
            type: 'LineString',
            coordinates: [
              [1216000, 475000],
              [1220000, 480000],
            ],
          },
        },
      ],
    } as any);

    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        defaultRecreationTypeCode="SIT"
        defaultNaturalResourceDistrict="DCC"
        defaultRecreationDistrict="RDCC"
        editMode={true}
        existingSectionIds={['River Way South', 'North Loop 1']}
      />,
    );

    fireEvent.change(screen.getByLabelText(/recreation type/i), {
      target: { value: 'RTE' },
    });
    fireEvent.change(screen.getByLabelText('Feature type'), {
      target: { value: 'LineString' },
    });

    const fileInput = screen.getByLabelText('Spatial file') as HTMLInputElement;
    const shpFile = new File(['shp-content'], 'submission.shp', {
      type: 'application/octet-stream',
    });
    fireEvent.change(fileInput, { target: { files: [shpFile] } });

    fireEvent.click(screen.getByText('Validate'));
    await waitFor(() => {
      expect(
        screen.getByText('Spatial file validated successfully.'),
      ).toBeDefined();
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Select feature 2 from map' }),
    );
    fireEvent.change(
      screen.getByLabelText('Select action for the selected feature'),
      {
        target: { value: 'RETIRE' },
      },
    );

    fireEvent.click(screen.getByRole('button', { name: /create request/i }));

    await waitFor(() => {
      expect(mockUpdateMapFeatures).toHaveBeenCalledWith(
        expect.objectContaining({
          recResourceId: 'REC123',
          newFeatures: [],
          amendedFeatures: [
            expect.objectContaining({ sectionId: 'River Way South' }),
          ],
          retiredFeatures: [
            expect.objectContaining({ sectionId: 'North Loop 1' }),
          ],
        }),
      );
    });
  });

  it('keeps new feature geometry independent from retired feature geometries in edit payload', async () => {
    const retiredSection13Geometry = {
      type: 'LineString',
      coordinates: [
        [1210000, 475000],
        [1211000, 475100],
        [1212000, 475200],
      ],
    };
    const retiredSection5Geometry = {
      type: 'LineString',
      coordinates: [
        [1213000, 475300],
        [1214000, 475400],
        [1215000, 475500],
      ],
    };
    const newCombinedGeometry = {
      type: 'LineString',
      coordinates: [
        [1200000, 470000],
        [1200500, 470300],
        [1201000, 470700],
        [1202000, 471100],
        [1203000, 471400],
        [1204000, 471800],
      ],
    };

    mockReadSpatialFile.mockResolvedValueOnce({
      type: 'FeatureCollection',
      crs: { type: 'name', properties: { name: 'EPSG:3005' } },
      features: [
        {
          type: 'Feature',
          properties: { OBJECTID: 1, section_id: '13' },
          geometry: retiredSection13Geometry,
        },
        {
          type: 'Feature',
          properties: { OBJECTID: 2, section_id: '5' },
          geometry: retiredSection5Geometry,
        },
        {
          type: 'Feature',
          properties: { OBJECTID: 3, section_id: 'The Johnson' },
          geometry: newCombinedGeometry,
        },
      ],
    } as any);

    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        editMode={true}
        existingSectionIds={['13', '5']}
      />,
    );

    fireEvent.change(screen.getByLabelText('Feature type'), {
      target: { value: 'LineString' },
    });

    const fileInput = screen.getByLabelText('Spatial file') as HTMLInputElement;
    const shpFile = new File(['shp-content'], 'submission.shp', {
      type: 'application/octet-stream',
    });
    fireEvent.change(fileInput, { target: { files: [shpFile] } });

    fireEvent.click(screen.getByText('Validate'));
    await waitFor(() => {
      expect(
        screen.getByText('Spatial file validated successfully.'),
      ).toBeDefined();
    });

    fireEvent.change(
      screen.getByLabelText('Select action for the selected feature'),
      {
        target: { value: 'RETIRE' },
      },
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Select feature 2 from map' }),
    );
    fireEvent.change(
      screen.getByLabelText('Select action for the selected feature'),
      {
        target: { value: 'RETIRE' },
      },
    );

    fireEvent.click(screen.getByRole('button', { name: /create request/i }));

    await waitFor(() => {
      expect(mockUpdateMapFeatures).toHaveBeenCalledTimes(1);
    });

    const updatePayload = mockUpdateMapFeatures.mock.calls[0]![0]!;
    expect(updatePayload.newFeatures).toHaveLength(1);
    expect(updatePayload.retiredFeatures).toHaveLength(2);

    expect(updatePayload.newFeatures[0]).toEqual(
      expect.objectContaining({
        sectionId: 'The Johnson',
        geometry: newCombinedGeometry,
      }),
    );
    expect(updatePayload.newFeatures[0].geometry.coordinates).toHaveLength(6);
    expect(updatePayload.newFeatures[0].geometry).not.toEqual(
      updatePayload.retiredFeatures[0].geometry,
    );
    expect(updatePayload.newFeatures[0].geometry).not.toEqual(
      updatePayload.retiredFeatures[1].geometry,
    );
  });

  it('shows feature-type validation message when geometry does not match selection', async () => {
    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        defaultRecreationTypeCode="SIT"
        defaultNaturalResourceDistrict="DCC"
        defaultRecreationDistrict="RDCC"
      />,
    );

    fireEvent.change(screen.getByLabelText('Feature type'), {
      target: { value: 'LineString' },
    });
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'valid@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Submitter name'), {
      target: { value: 'Valid User' },
    });

    const fileInput = screen.getByLabelText('Spatial file') as HTMLInputElement;
    const file = new File(['shp-content'], 'submission.shp', {
      type: 'application/octet-stream',
    });
    fireEvent.change(fileInput, { target: { files: [file] } });

    fireEvent.click(screen.getByText('Validate'));

    await waitFor(() => {
      expect(
        screen.getByText(
          /Feature #1 geometry type \(Polygon\) does not match expected LineString\./,
        ),
      ).toBeDefined();
    });
  });

  it('blocks request creation until required fields are completed, including feature type', async () => {
    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        defaultRecreationTypeCode=""
        defaultNaturalResourceDistrict=""
        defaultRecreationDistrict=""
      />,
    );

    const fileInput = screen.getByLabelText('Spatial file') as HTMLInputElement;
    const shpFile = new File(['shp-content'], 'submission.shp', {
      type: 'application/octet-stream',
    });
    fireEvent.change(fileInput, { target: { files: [shpFile] } });

    fireEvent.click(screen.getByText('Validate'));

    await waitFor(() => {
      expect(
        screen.getByText('Spatial file validated successfully.'),
      ).toBeDefined();
    });

    const createRequestButton = screen.getByRole('button', {
      name: 'Create request',
    });
    expect(createRequestButton).toBeDisabled();

    fireEvent.click(createRequestButton);

    expect(mockCreateMapFeatures).not.toHaveBeenCalled();
  });

  it('shows validation message when a non-.shp file is uploaded', async () => {
    mockReadSpatialFile.mockRejectedValueOnce(
      new Error('Only .zip or .shp uploads are supported in this workflow.'),
    );

    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        defaultRecreationTypeCode="SIT"
        defaultNaturalResourceDistrict="DCC"
        defaultRecreationDistrict="RDCC"
      />,
    );

    const fileInput = screen.getByLabelText('Spatial file') as HTMLInputElement;
    const dbfFile = new File(['dbf-content'], 'submission.dbf', {
      type: 'application/octet-stream',
    });
    fireEvent.change(fileInput, { target: { files: [dbfFile] } });

    fireEvent.click(screen.getByText('Validate'));

    await waitFor(() => {
      expect(screen.getByText(/Unable to parse shapefile:/i)).toBeDefined();
    });

    expect(
      screen.getByText(/Only \.zip or \.shp uploads are supported/i),
    ).toBeDefined();
  });

  it('reuses already-loaded features when validate is clicked a second time', async () => {
    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        defaultRecreationTypeCode="SIT"
        defaultNaturalResourceDistrict="DCC"
        defaultRecreationDistrict="RDCC"
      />,
    );

    fireEvent.change(screen.getByLabelText('Feature type'), {
      target: { value: 'Polygon' },
    });

    const fileInput = screen.getByLabelText('Spatial file') as HTMLInputElement;
    const shpFile = new File(['shp-content'], 'submission.shp', {
      type: 'application/octet-stream',
    });
    fireEvent.change(fileInput, { target: { files: [shpFile] } });

    fireEvent.click(screen.getByText('Validate'));
    await waitFor(() => {
      expect(
        screen.getByText('Spatial file validated successfully.'),
      ).toBeDefined();
    });

    fireEvent.click(screen.getByText('Validate'));

    expect(mockReadSpatialFile).toHaveBeenCalledTimes(1);
  });

  it('shows an error message when request creation fails', async () => {
    mockCreateMapFeatures.mockRejectedValueOnce(
      new Error('Service unavailable'),
    );

    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        defaultRecreationTypeCode="RTE"
        defaultNaturalResourceDistrict="DCC"
        defaultRecreationDistrict="RDCC"
      />,
    );

    fireEvent.change(screen.getByLabelText('Feature type'), {
      target: { value: 'Polygon' },
    });

    const fileInput = screen.getByLabelText('Spatial file') as HTMLInputElement;
    const shpFile = new File(['shp-content'], 'submission.shp', {
      type: 'application/octet-stream',
    });
    fireEvent.change(fileInput, { target: { files: [shpFile] } });

    fireEvent.click(screen.getByText('Validate'));
    await waitFor(() => {
      expect(
        screen.getByText('Spatial file validated successfully.'),
      ).toBeDefined();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Create request' }));

    await waitFor(() => {
      expect(
        screen.getByText(/Unable to create request: Service unavailable/),
      ).toBeDefined();
    });
  });

  it('calls onCancel after successful request creation when callback is provided', async () => {
    const onCancel = vi.fn();

    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        defaultRecreationTypeCode="RTE"
        defaultNaturalResourceDistrict="DCC"
        defaultRecreationDistrict="RDCC"
        onCancel={onCancel}
      />,
    );

    fireEvent.change(screen.getByLabelText('Feature type'), {
      target: { value: 'Polygon' },
    });

    const fileInput = screen.getByLabelText('Spatial file') as HTMLInputElement;
    const shpFile = new File(['shp-content'], 'submission.shp', {
      type: 'application/octet-stream',
    });
    fireEvent.change(fileInput, { target: { files: [shpFile] } });

    fireEvent.click(screen.getByText('Validate'));
    await waitFor(() => {
      expect(
        screen.getByText('Spatial file validated successfully.'),
      ).toBeDefined();
    });

    fireEvent.click(screen.getByRole('button', { name: /create request/i }));

    await waitFor(() => {
      expect(onCancel).toHaveBeenCalledTimes(1);
    });
  });

  it('dismisses district options warning when loading options fails', () => {
    mockUseGetRecreationResourceOptions.mockReturnValue({
      data: [],
      isLoading: false,
      isError: true,
      error: new Error('failed to fetch'),
      refetch: vi.fn(),
    } as any);

    render(<SpatialSubmissionSection recResourceId="REC123" />);

    expect(
      screen.getByText(
        'Unable to load district/type options. Please refresh and try again.',
      ),
    ).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Close alert' }));

    expect(
      screen.queryByText(
        'Unable to load district/type options. Please refresh and try again.',
      ),
    ).toBeNull();
  });

  it('requests only resource type options when using compact geospatial form', () => {
    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        useGeospatialCompactForm={true}
      />,
    );

    expect(mockUseGetRecreationResourceOptions).toHaveBeenCalledWith([
      GetOptionsByTypesTypesEnum.ResourceType,
    ]);
    expect(screen.queryByLabelText('Natural resource district')).toBeNull();
    expect(screen.queryByLabelText('Recreation district')).toBeNull();
  });

  it('renders embedded heading and cancel handler when provided', () => {
    const onCancel = vi.fn();

    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        showCreateHeading={true}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByText('Create new')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('renders the supplied embedded heading', () => {
    render(
      <SpatialSubmissionSection
        recResourceId="REC123"
        showCreateHeading
        embeddedHeading="Amend"
        useGeospatialCompactForm
      />,
    );

    expect(screen.getByRole('heading', { name: 'Amend' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Create new' })).toBeNull();
  });
});

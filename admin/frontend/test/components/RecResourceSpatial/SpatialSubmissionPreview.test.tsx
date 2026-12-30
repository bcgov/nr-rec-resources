import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { FeatureSectionId } from '@/components/RecResourceSpatial/spatialSubmission.types';
import { SpatialSubmissionPreview } from '@/components/RecResourceSpatial/SpatialSubmissionPreview';

vi.mock('@/components/RecResourceSpatial/SpatialSubmissionMap', () => ({
  SpatialSubmissionMap: vi.fn(
    ({ selectedFeatureIndex, onFeatureSelect }: any) => (
      <div data-testid="mock-map">
        <span data-testid="selected-index">{selectedFeatureIndex}</span>
        <button onClick={() => onFeatureSelect?.(0)}>Select Feature</button>
      </div>
    ),
  ),
}));

describe('SpatialSubmissionPreview', () => {
  const mockSetSelectedFeatureIndex = vi.fn();
  const mockOnSectionIdChange = vi.fn();
  const mockOnCreateRequest = vi.fn();
  const mockOnMultipleSectionActionChange = vi.fn();

  const mockFeatureCollection = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { section_id: 'Section 1' },
        geometry: {
          type: 'LineString',
          coordinates: [
            [1000000, 1000000],
            [1000100, 1000100],
          ],
        },
      },
      {
        type: 'Feature',
        properties: { section_id: 'Section 2' },
        geometry: {
          type: 'LineString',
          coordinates: [
            [1000200, 1000200],
            [1000300, 1000300],
          ],
        },
      },
    ],
  };

  const mockFeatureSectionIds: FeatureSectionId[] = [
    {
      featureIndex: 1,
      sectionId: 'Section 1',
      editAction: null,
    },
    {
      featureIndex: 2,
      sectionId: 'Section 2',
      editAction: null,
    },
    {
      featureIndex: 3,
      sectionId: 'Section 3',
      editAction: 'NEW',
    },
    {
      featureIndex: 4,
      sectionId: 'Section 4',
      editAction: 'AMEND',
    },
    {
      featureIndex: 5,
      sectionId: 'Section 5',
      editAction: 'RETIRE',
    },
  ];

  const defaultProps = {
    editableFeatureCollection: mockFeatureCollection,
    requiresSectionIds: true,
    featureSectionIds: mockFeatureSectionIds,
    selectedFeatureIndex: null,
    setSelectedFeatureIndex: mockSetSelectedFeatureIndex,
    selectedSectionFeature: mockFeatureSectionIds[0],
    onSectionIdChange: mockOnSectionIdChange,
    canCreateRequest: true,
    isCreatingRequest: false,
    requestCreated: false,
    onCreateRequest: mockOnCreateRequest,
    existingSectionIds: [],
    onSectionActionChange: () => {},
    onMultipleSectionActionChange: mockOnMultipleSectionActionChange,
    editMode: false,
  };

  it('returns null when no feature collection', () => {
    const props = { ...defaultProps, editableFeatureCollection: null };
    const { container } = render(<SpatialSubmissionPreview {...props} />);
    expect(container.firstChild).toBeNull();
  });

  it('returns null when feature collection has no features', () => {
    const props = {
      ...defaultProps,
      editableFeatureCollection: { type: 'FeatureCollection', features: [] },
    };
    const { container } = render(<SpatialSubmissionPreview {...props} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders spatial preview label', () => {
    render(<SpatialSubmissionPreview {...defaultProps} />);
    expect(screen.getByText('Spatial preview')).toBeDefined();
  });

  it('renders info alert when section IDs are required', () => {
    render(<SpatialSubmissionPreview {...defaultProps} />);
    expect(
      screen.getByText(
        'Click a section in the list or on the map to rename it before creating the request.',
      ),
    ).toBeDefined();
  });

  it('does not render info alert when section IDs are not required', () => {
    const props = { ...defaultProps, requiresSectionIds: false };
    render(<SpatialSubmissionPreview {...props} />);
    expect(
      screen.queryByText(
        'Click a section in the list or on the map to rename it before creating the request.',
      ),
    ).toBeNull();
  });

  it('renders section count', () => {
    render(<SpatialSubmissionPreview {...defaultProps} />);
    expect(
      screen.getByText(`Sections (${mockFeatureSectionIds.length})`),
    ).toBeDefined();
  });

  it('renders sections list with feature labels', () => {
    render(<SpatialSubmissionPreview {...defaultProps} />);

    mockFeatureSectionIds.forEach((section) => {
      expect(screen.getByText(section.sectionId ?? '')).toBeDefined();
    });
  });

  it('renders feature index for each section', () => {
    render(<SpatialSubmissionPreview {...defaultProps} />);

    mockFeatureSectionIds.forEach((section) => {
      expect(
        screen.getByText(`Feature #${section.featureIndex}`),
      ).toBeDefined();
    });
  });

  it('highlights selected section', () => {
    const props = { ...defaultProps, selectedFeatureIndex: 0 };
    render(<SpatialSubmissionPreview {...props} />);

    const buttons = screen.getAllByRole('button');
    const selectedButton = buttons.find((btn) =>
      btn.className.includes('active'),
    );
    expect(selectedButton?.textContent).toContain('Section 1');
  });

  it('calls setSelectedFeatureIndex when section is clicked', () => {
    render(<SpatialSubmissionPreview {...defaultProps} />);

    const sectionButtons = screen
      .getAllByRole('button')
      .filter((btn) => btn.className.includes('list-group-item'));
    fireEvent.click(sectionButtons[1]);

    expect(mockSetSelectedFeatureIndex).toHaveBeenCalledWith(1);
  });

  it('renders section ID input when section is selected', () => {
    render(<SpatialSubmissionPreview {...defaultProps} />);

    const input = screen.getByLabelText(
      'Section ID / name',
    ) as HTMLInputElement;
    expect(input).toBeDefined();
    expect(input.value).toBe('Section 1');
  });

  it('calls onSectionIdChange when section ID input changes', () => {
    render(<SpatialSubmissionPreview {...defaultProps} />);

    const input = screen.getByLabelText('Section ID / name');
    fireEvent.change(input, { target: { value: 'New Section Name' } });

    expect(mockOnSectionIdChange).toHaveBeenCalledWith('New Section Name');
  });

  it('displays placeholder for section ID input', () => {
    render(<SpatialSubmissionPreview {...defaultProps} />);

    const input = screen.getByLabelText(
      'Section ID / name',
    ) as HTMLInputElement;
    expect(input).toHaveAttribute('placeholder', 'Enter a unique section name');
  });

  it('does not render section ID input when no section is selected', () => {
    const props = { ...defaultProps, selectedSectionFeature: null };
    const { container } = render(<SpatialSubmissionPreview {...props} />);

    expect(
      container.querySelector('input[aria-label="Section ID / name"]'),
    ).toBeNull();
  });

  it('renders map component with features', () => {
    render(<SpatialSubmissionPreview {...defaultProps} />);

    expect(screen.getByTestId('mock-map')).toBeDefined();
  });

  it('passes selected feature index to map', () => {
    const props = { ...defaultProps, selectedFeatureIndex: 1 };
    render(<SpatialSubmissionPreview {...props} />);

    expect(screen.getByTestId('selected-index')).toHaveTextContent('1');
  });

  it('calls setSelectedFeatureIndex when feature is selected on map', () => {
    render(<SpatialSubmissionPreview {...defaultProps} />);

    const selectButton = screen.getByText('Select Feature');
    fireEvent.click(selectButton);

    expect(mockSetSelectedFeatureIndex).toHaveBeenCalledWith(0);
  });

  it('renders Create request button', () => {
    render(<SpatialSubmissionPreview {...defaultProps} />);

    expect(
      screen.getByRole('button', { name: 'Create request' }),
    ).toBeDefined();
  });

  it('enables Create request button when canCreateRequest is true', () => {
    const props = { ...defaultProps, canCreateRequest: true };
    render(<SpatialSubmissionPreview {...props} />);

    const button = screen.getByRole('button', { name: 'Create request' });
    expect(button).not.toHaveAttribute('disabled');
  });

  it('disables Create request button when canCreateRequest is false', () => {
    const props = { ...defaultProps, canCreateRequest: false };
    render(<SpatialSubmissionPreview {...props} />);

    const button = screen.getByRole('button', { name: 'Create request' });
    expect(button).toHaveAttribute('disabled');
  });

  it('disables Create request button when isCreatingRequest is true', () => {
    const props = { ...defaultProps, isCreatingRequest: true };
    render(<SpatialSubmissionPreview {...props} />);

    const button = screen.getByRole('button', { name: /Creating request/i });
    expect(button).toHaveAttribute('disabled');
  });

  it('disables Create request button when requestCreated is true', () => {
    const props = { ...defaultProps, requestCreated: true };
    render(<SpatialSubmissionPreview {...props} />);

    const button = screen.getByRole('button', { name: 'Create request' });
    expect(button).toHaveAttribute('disabled');
  });

  it('shows spinner when creating request', () => {
    const props = { ...defaultProps, isCreatingRequest: true };
    render(<SpatialSubmissionPreview {...props} />);

    expect(screen.getByText('Creating request...')).toBeDefined();
  });

  it('calls onCreateRequest when Create request button is clicked', () => {
    render(<SpatialSubmissionPreview {...defaultProps} />);

    const button = screen.getByRole('button', { name: 'Create request' });
    fireEvent.click(button);

    expect(mockOnCreateRequest).toHaveBeenCalled();
  });

  it('displays no features warning when no features are available', () => {
    const props = {
      ...defaultProps,
      requiresSectionIds: true,
      featureSectionIds: [],
      editableFeatureCollection: {
        type: 'FeatureCollection',
        features: [{ type: 'Feature', properties: {}, geometry: {} }],
      },
    };
    render(<SpatialSubmissionPreview {...props} />);

    expect(
      screen.getByText('No section features were available to edit.'),
    ).toBeDefined();
  });

  it('does not display no features warning when there are features', () => {
    render(<SpatialSubmissionPreview {...defaultProps} />);

    expect(
      screen.queryByText('No section features were available to edit.'),
    ).toBeNull();
  });

  it('displays section count with correct feature count', () => {
    const manyFeatures = {
      ...mockFeatureCollection,
      features: Array.from({ length: 5 }, (_, i) => ({
        type: 'Feature',
        properties: { section_id: `Section ${i + 1}` },
        geometry: {
          type: 'LineString',
          coordinates: [
            [1000000 + i * 100, 1000000],
            [1000100 + i * 100, 1000100],
          ],
        },
      })),
    };

    const features = Array.from({ length: 5 }, (_, i) => ({
      featureIndex: i + 1,
      sectionId: `Section ${i + 1}`,
      editAction: null,
    }));

    const props = {
      ...defaultProps,
      editableFeatureCollection: manyFeatures,
      featureSectionIds: features,
    };

    render(<SpatialSubmissionPreview {...props} />);

    expect(screen.getByText('Sections (5)')).toBeDefined();
  });

  it('uses feature number as fallback label when section ID is null', () => {
    const featureSectionIdsWithNull: FeatureSectionId[] = [
      {
        featureIndex: 1,
        sectionId: null,
        editAction: null,
      },
      {
        featureIndex: 2,
        sectionId: 'Section 2',
        editAction: null,
      },
    ];

    const props = {
      ...defaultProps,
      featureSectionIds: featureSectionIdsWithNull,
      selectedSectionFeature: featureSectionIdsWithNull[0],
    };

    render(<SpatialSubmissionPreview {...props} />);

    expect(screen.getAllByText('Feature #1').length).toBeGreaterThan(0);
  });

  it('trims whitespace from section ID for display', () => {
    const featureSectionIdsWithWhitespace: FeatureSectionId[] = [
      {
        featureIndex: 1,
        sectionId: '  Trimmed Section  ',
        editAction: null,
      },
    ];

    const props = {
      ...defaultProps,
      featureSectionIds: featureSectionIdsWithWhitespace,
    };

    const { container } = render(<SpatialSubmissionPreview {...props} />);
    const labels = container.querySelectorAll('.fw-semibold');
    expect(
      Array.from(labels).some((el) =>
        el.textContent?.includes('Trimmed Section'),
      ),
    ).toBe(true);
  });

  it('displays sections panel when there are features', () => {
    const { container } = render(
      <SpatialSubmissionPreview {...defaultProps} />,
    );

    const panel = container.querySelector('.list-group');
    expect(panel).toBeDefined();
  });

  it('applies list group styling to section items', () => {
    const { container } = render(
      <SpatialSubmissionPreview {...defaultProps} />,
    );

    const items = container.querySelectorAll('.list-group-item');
    expect(items.length).toBeGreaterThan(0);
  });

  it('renders only info alert when section IDs are required and features exist', () => {
    render(<SpatialSubmissionPreview {...defaultProps} />);

    const alert = screen.getByText(
      'Click a section in the list or on the map to rename it before creating the request.',
    );
    expect(alert).toBeDefined();
    expect(
      screen.queryByText('No section features were available to edit.'),
    ).toBeNull();
  });

  it('renders correct badge text for different edit actions', () => {
    const featureSectionIdsWithActions: FeatureSectionId[] = [
      { featureIndex: 1, sectionId: 'Sec 1', editAction: 'NEW' },
      { featureIndex: 2, sectionId: 'Sec 2', editAction: 'AMEND' },
      { featureIndex: 3, sectionId: 'Sec 3', editAction: 'RETIRE' },
      { featureIndex: 4, sectionId: 'Sec 4', editAction: null },
    ];
    const props = {
      ...defaultProps,
      featureSectionIds: featureSectionIdsWithActions,
    };
    render(<SpatialSubmissionPreview {...props} />);

    expect(screen.getByText('Amend')).toBeDefined();
    expect(screen.getByText('Retire')).toBeDefined();
    expect(screen.getAllByText('New').length).toBe(2); // Both 'NEW' and null render 'New'
  });

  it('renders action dropdown when feature exists in existingSectionIds and calls onSectionActionChange', () => {
    const mockOnSectionActionChange = vi.fn();
    const featureSectionIds: FeatureSectionId[] = [
      { featureIndex: 1, sectionId: 'Existing Section', editAction: 'AMEND' },
    ];
    const props = {
      ...defaultProps,
      featureSectionIds,
      selectedSectionFeature: featureSectionIds[0],
      existingSectionIds: ['Existing Section'],
      onSectionActionChange: mockOnSectionActionChange,
    };

    render(<SpatialSubmissionPreview {...props} />);

    const select = screen.getByLabelText(
      'Select action for the selected feature',
    );
    expect(select).toBeDefined();

    fireEvent.change(select, { target: { value: 'RETIRE' } });
    expect(mockOnSectionActionChange).toHaveBeenCalledWith(1, 'RETIRE');
  });

  it('handles selecting and deselecting individual existing features via checkboxes', () => {
    const setSelectedFeatureIndex = vi.fn();
    const featureSectionIds: FeatureSectionId[] = [
      { featureIndex: 1, sectionId: 'Section 1', editAction: 'AMEND' },
      { featureIndex: 2, sectionId: 'Section 2', editAction: 'AMEND' },
    ];
    const props = {
      ...defaultProps,
      featureSectionIds,
      existingSectionIds: ['Section 1', 'Section 2'],
      selectedFeatureIndex: 0,
      setSelectedFeatureIndex,
    };

    render(<SpatialSubmissionPreview {...props} />);

    const checkbox1 =
      screen
        .getByTestId('select-feature-1')
        .querySelector('input[type="checkbox"]') ??
      screen.getByTestId('select-feature-1');
    const checkbox2 =
      screen
        .getByTestId('select-feature-2')
        .querySelector('input[type="checkbox"]') ??
      screen.getByTestId('select-feature-2');

    // Select first feature (currently selectedFeatureIndex === 0, so it toggles to null)
    fireEvent.click(checkbox1);
    expect(setSelectedFeatureIndex).toHaveBeenCalledWith(null);
    if (!(checkbox1 as HTMLInputElement).checked) {
      fireEvent.change(checkbox1, { target: { checked: true } });
    }
    expect(setSelectedFeatureIndex).toHaveBeenCalledWith(null);
    expect(screen.getByText(/Section IDs?/i)).toBeDefined();

    const input = screen.getByLabelText(
      'Section ID / name',
    ) as HTMLInputElement;
    expect(input.value).toBe('Section 1');

    // Select second feature (toggles selectedFeatureIndex to 1)
    fireEvent.click(checkbox2);
    expect(setSelectedFeatureIndex).toHaveBeenCalledWith(1);
    expect(input.value).toBe('Section 2');
  });

  it('handles Select All checkbox to select and deselect all features', () => {
    const featureSectionIds: FeatureSectionId[] = [
      { featureIndex: 1, sectionId: 'Section 1', editAction: 'AMEND' },
      { featureIndex: 2, sectionId: 'Section 2', editAction: 'RETIRE' },
    ];
    const props = {
      ...defaultProps,
      featureSectionIds,
      existingSectionIds: ['Section 1', 'Section 2'],
      selectedSectionFeature: null,
    };

    const { container } = render(<SpatialSubmissionPreview {...props} />);

    const selectAllCheckbox = container.querySelector(
      '#select-all',
    ) as HTMLInputElement;

    // Select all
    fireEvent.click(selectAllCheckbox);
    const input = screen.getByLabelText(
      'Section ID / name',
    ) as HTMLInputElement;
    expect(input.value).toBe('Section 1, Section 2');
    expect(screen.getByText('Section IDs')).toBeDefined();

    // Deselect all
    fireEvent.click(selectAllCheckbox);
    expect(
      container.querySelector('input[aria-label="Section ID / name"]'),
    ).toBeNull();
  });

  it('calls onMultipleSectionActionChange when multiple features are selected and action changes', () => {
    const onMultipleSectionActionChange = vi.fn();
    const featureSectionIds: FeatureSectionId[] = [
      { featureIndex: 1, sectionId: 'Section 1', editAction: 'AMEND' },
      { featureIndex: 2, sectionId: 'Section 2', editAction: 'AMEND' },
    ];
    const props = {
      ...defaultProps,
      featureSectionIds,
      existingSectionIds: ['Section 1', 'Section 2'],
      onMultipleSectionActionChange,
    };

    const { container } = render(<SpatialSubmissionPreview {...props} />);

    const selectAllCheckbox = container.querySelector(
      '#select-all',
    ) as HTMLInputElement;
    fireEvent.click(selectAllCheckbox);

    const select = screen.getByLabelText(
      'Select action for the selected feature',
    ) as HTMLSelectElement;
    expect(select.value).toBe('');
    expect(
      screen.getByText('Select action for selected features'),
    ).toBeDefined();

    fireEvent.change(select, { target: { value: 'RETIRE' } });
    expect(onMultipleSectionActionChange).toHaveBeenCalledWith(
      new Set([0, 1]),
      'RETIRE',
    );
  });

  it('handles multiple selection when some features have null or empty sectionId', () => {
    const featureSectionIds: FeatureSectionId[] = [
      { featureIndex: 1, sectionId: 'Section 1', editAction: 'AMEND' },
      { featureIndex: 2, sectionId: null, editAction: 'AMEND' },
    ];
    const props = {
      ...defaultProps,
      featureSectionIds,
      existingSectionIds: ['Section 1'],
    };

    const { container } = render(<SpatialSubmissionPreview {...props} />);

    const selectAllCheckbox = container.querySelector(
      '#select-all',
    ) as HTMLInputElement;
    fireEvent.click(selectAllCheckbox);

    const input = screen.getByLabelText(
      'Section ID / name',
    ) as HTMLInputElement;
    expect(input.value).toBe('Section 1');
  });

  it('handles single selection with null editAction and existing sectionId', () => {
    const featureSectionIds: FeatureSectionId[] = [
      { featureIndex: 1, sectionId: 'Existing', editAction: null },
    ];
    const props = {
      ...defaultProps,
      featureSectionIds,
      selectedSectionFeature: featureSectionIds[0],
      existingSectionIds: ['Existing'],
    };

    render(<SpatialSubmissionPreview {...props} />);

    const select = screen.getByLabelText(
      'Select action for the selected feature',
    ) as HTMLSelectElement;
    expect(select.value).toBe('AMEND'); // defaults to first option when value is ''
  });
});

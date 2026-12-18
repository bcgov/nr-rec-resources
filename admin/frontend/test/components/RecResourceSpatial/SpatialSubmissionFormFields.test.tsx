import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { DEFAULT_WIZARD_VALUES } from '@/components/RecResourceSpatial/SpatialSubmissionSection.constants';
import { SpatialSubmissionFormFields } from '@/components/RecResourceSpatial/SpatialSubmissionFormFields';
import { WizardValues } from '@/components/RecResourceSpatial/SpatialSubmissionSection.types';

describe('SpatialSubmissionFormFields', () => {
  const mockSetValues = vi.fn();
  const mockSetMetadata = vi.fn();
  const mockHasMissingField = vi.fn();
  const mockOnSpatialFilesChange = vi.fn();
  const mockOnValidateSpatialFile = vi.fn();

  const defaultProps = {
    values: DEFAULT_WIZARD_VALUES,
    setValues: mockSetValues,
    setMetadata: mockSetMetadata,
    hasMissingField: mockHasMissingField,
    recreationTypeOptions: [
      { id: 'SIT', label: 'Site' },
      { id: 'RTE', label: 'Route' },
    ],
    naturalResourceDistrictOptions: [
      { id: 'DCC', label: 'Chilliwack Natural Resource District' },
    ],
    recreationDistrictOptions: [
      { id: 'RDCC', label: 'Chilliwack Recreation District' },
    ],
    areDistrictOptionsLoading: false,
    requestCreated: false,
    isProcessing: false,
    onSpatialFilesChange: mockOnSpatialFilesChange,
    onValidateSpatialFile: mockOnValidateSpatialFile,
  };

  beforeEach(() => {
    vi.resetAllMocks();
    mockHasMissingField.mockReturnValue(false);
  });

  it('renders all form fields', () => {
    render(<SpatialSubmissionFormFields {...defaultProps} />);

    expect(screen.getByLabelText('Recreation name')).toBeDefined();
    expect(screen.getByLabelText('Recreation type')).toBeDefined();
    expect(screen.getByLabelText('Feature type')).toBeDefined();
    expect(screen.getByLabelText('Email address')).toBeDefined();
    expect(screen.getByLabelText('Submitter name')).toBeDefined();
    expect(screen.getByLabelText('Natural resource district')).toBeDefined();
    expect(screen.getByLabelText('Recreation district')).toBeDefined();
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
    expect(screen.getByLabelText('REC#')).toBeDefined();
    expect(screen.getByLabelText('Coordinate system')).toBeDefined();
    expect(screen.getByLabelText('Spatial file')).toBeDefined();
    expect(screen.getByText('Validate')).toBeDefined();
  });

  it('renders REC# as readonly and disabled', () => {
    render(<SpatialSubmissionFormFields {...defaultProps} />);

    const recInput = screen.getByLabelText('REC#') as HTMLInputElement;
    expect(recInput).toHaveAttribute('readonly');
    expect(recInput).toHaveAttribute('disabled');
  });

  it('renders Coordinate system as readonly and disabled', () => {
    render(<SpatialSubmissionFormFields {...defaultProps} />);

    const coordInput = screen.getByLabelText(
      'Coordinate system',
    ) as HTMLInputElement;
    expect(coordInput).toHaveAttribute('readonly');
    expect(coordInput).toHaveAttribute('disabled');
  });

  it('disables spatial file input when request is created', () => {
    const props = { ...defaultProps, requestCreated: true };
    render(<SpatialSubmissionFormFields {...props} />);

    const fileInput = screen.getByLabelText('Spatial file') as HTMLInputElement;
    expect(fileInput).toHaveAttribute('disabled');
  });

  it('disables validate button when processing', () => {
    const props = { ...defaultProps, isProcessing: true };
    render(<SpatialSubmissionFormFields {...props} />);

    const validateBtn = screen.getByRole('button', { name: 'Validating...' });
    expect(validateBtn).toHaveAttribute('disabled');
  });

  it('shows validating spinner when processing', () => {
    const props = { ...defaultProps, isProcessing: true };
    render(<SpatialSubmissionFormFields {...props} />);

    expect(screen.getByText('Validating...')).toBeDefined();
  });

  it('calls onSpatialFilesChange when file is selected', () => {
    render(<SpatialSubmissionFormFields {...defaultProps} />);

    const fileInput = screen.getByLabelText('Spatial file');
    const file = new File(['test'], 'test.shp', {
      type: 'application/octet-stream',
    });
    fireEvent.change(fileInput, { target: { files: [file] } });

    expect(mockOnSpatialFilesChange).toHaveBeenCalled();
  });

  it('calls onValidateSpatialFile when validate button is clicked', () => {
    render(<SpatialSubmissionFormFields {...defaultProps} />);

    fireEvent.click(screen.getByText('Validate'));

    expect(mockOnValidateSpatialFile).toHaveBeenCalled();
  });

  it('displays recreation type options', () => {
    render(<SpatialSubmissionFormFields {...defaultProps} />);

    expect(screen.getByRole('option', { name: 'Site' })).toBeDefined();
    expect(screen.getByRole('option', { name: 'Route' })).toBeDefined();
  });

  it('updates recreation type when selected', () => {
    render(<SpatialSubmissionFormFields {...defaultProps} />);

    const select = screen.getByLabelText('Recreation type');
    fireEvent.change(select, { target: { value: 'RTE' } });

    expect(mockSetValues).toHaveBeenCalled();
  });

  it('groups all recreation types and updates the feature type when selections change', () => {
    const options = [
      { id: 'IF', label: 'Interpretive forest' },
      { id: 'RR', label: 'Recreation reserve' },
      { id: 'SIT', label: 'Recreation site' },
      { id: 'TRB', label: 'Trail based recreation area' },
      { id: 'IFT', label: 'Interpretive forest trail' },
      { id: 'RTE', label: 'Recreation trail established' },
      { id: 'RTR', label: 'Recreation trail reserve' },
      { id: 'TBL', label: 'Trail based recreation linear' },
    ];
    const Form = () => {
      const [values, setValues] = useState(DEFAULT_WIZARD_VALUES);
      return (
        <SpatialSubmissionFormFields
          {...defaultProps}
          values={values}
          setValues={setValues}
          recreationTypeOptions={options}
        />
      );
    };
    render(<Form />);

    for (const [index, option] of options.entries()) {
      const expected = index < 4 ? 'Polygon' : 'Linear';
      expect(screen.getByRole('group', { name: expected })).toContainElement(
        screen.getByRole('option', { name: option.label }),
      );
      fireEvent.change(screen.getByLabelText('Recreation type'), {
        target: { value: option.id },
      });
      expect(screen.getByLabelText('Feature type')).toHaveValue(
        expected === 'Linear' ? 'LineString' : 'Polygon',
      );
    }
    fireEvent.change(screen.getByLabelText('Recreation type'), {
      target: { value: 'SIT' },
    });
    expect(screen.getByLabelText('Feature type')).toHaveValue('Polygon');
    fireEvent.change(screen.getByLabelText('Recreation type'), {
      target: { value: '' },
    });
    expect(screen.getByLabelText('Feature type')).toHaveValue('');
  });

  it('infers a preset recreation type when its options arrive later', () => {
    const values = { ...DEFAULT_WIZARD_VALUES, recreationType: 'SIT' };
    const { rerender } = render(
      <SpatialSubmissionFormFields
        {...defaultProps}
        values={values}
        recreationTypeOptions={[]}
      />,
    );
    expect(mockSetValues).not.toHaveBeenCalled();

    rerender(
      <SpatialSubmissionFormFields
        {...defaultProps}
        values={values}
        recreationTypeOptions={[{ id: 'SIT', label: 'Renamed site' }]}
      />,
    );
    const updater = mockSetValues.mock.calls.at(-1)?.[0] as (
      previous: WizardValues,
    ) => WizardValues;
    expect(updater(values).featureType).toBe('Polygon');
    expect(updater({ ...values, featureType: 'LineString' }).featureType).toBe(
      'LineString',
    );
  });

  it('auto-populates feature type to Polygon when a polygon recreation type is selected', () => {
    render(
      <SpatialSubmissionFormFields
        {...defaultProps}
        recreationTypeOptions={[
          { id: 'SITE', label: 'Recreation Site' },
          { id: 'TRAIL', label: 'Recreation trail established' },
        ]}
      />,
    );

    fireEvent.change(screen.getByLabelText('Recreation type'), {
      target: { value: 'SITE' },
    });

    const updater = mockSetValues.mock.calls.at(-1)?.[0] as (
      values: WizardValues,
    ) => WizardValues;
    const result = updater(DEFAULT_WIZARD_VALUES);

    expect(result.recreationType).toBe('SITE');
    expect(result.featureType).toBe('Polygon');
  });

  it('preserves current feature type for ungrouped recreation types', () => {
    render(
      <SpatialSubmissionFormFields
        {...defaultProps}
        recreationTypeOptions={[
          { id: 'OTHER', label: 'Other type' },
          { id: 'TRAIL', label: 'Recreation trail established' },
        ]}
      />,
    );

    fireEvent.change(screen.getByLabelText('Recreation type'), {
      target: { value: 'OTHER' },
    });

    const updater = mockSetValues.mock.calls.at(-1)?.[0] as (
      values: WizardValues,
    ) => WizardValues;
    const result = updater({
      ...DEFAULT_WIZARD_VALUES,
      featureType: 'LineString',
    });

    expect(result.recreationType).toBe('OTHER');
    expect(result.featureType).toBe('LineString');
  });

  it('auto-populates feature type on initial render when recreation type is preset', async () => {
    render(
      <SpatialSubmissionFormFields
        {...defaultProps}
        values={{
          ...DEFAULT_WIZARD_VALUES,
          recreationType: 'SITE',
        }}
        recreationTypeOptions={[
          { id: 'SITE', label: 'Recreation Site' },
          { id: 'TRAIL', label: 'Recreation trail established' },
        ]}
      />,
    );

    await waitFor(() => {
      expect(mockSetValues).toHaveBeenCalled();
    });

    const updater = mockSetValues.mock.calls.at(-1)?.[0] as (
      values: WizardValues,
    ) => WizardValues;
    const result = updater({
      ...DEFAULT_WIZARD_VALUES,
      recreationType: 'SITE',
    });

    expect(result.featureType).toBe('Polygon');
  });

  it.each([
    { selection: 'TRAIL', expected: 'LineString' },
    { selection: '', expected: '' },
  ])(
    'sets feature type to $expected when selecting $selection',
    ({ selection, expected }) => {
      const values = {
        ...DEFAULT_WIZARD_VALUES,
        recreationType: 'SITE',
        featureType: 'Polygon',
      };
      render(
        <SpatialSubmissionFormFields
          {...defaultProps}
          values={values}
          recreationTypeOptions={[
            { id: 'SITE', label: 'Recreation Site' },
            { id: 'TRAIL', label: '  RECREATION TRAIL ESTABLISHED  ' },
          ]}
        />,
      );

      fireEvent.change(screen.getByLabelText('Recreation type'), {
        target: { value: selection },
      });

      expect(mockSetValues).toHaveBeenCalledTimes(1);
      const updater = mockSetValues.mock.calls[0][0] as (
        previous: WizardValues,
      ) => WizardValues;
      expect(updater(values)).toEqual({
        ...values,
        recreationType: selection,
        featureType: expected,
      });
    },
  );

  it('infers a linear feature type for a preset trail', () => {
    const values = { ...DEFAULT_WIZARD_VALUES, recreationType: 'TRAIL' };
    render(
      <SpatialSubmissionFormFields
        {...defaultProps}
        values={values}
        recreationTypeOptions={[
          { id: 'TRAIL', label: 'Rec trail established' },
        ]}
      />,
    );

    expect(mockSetValues).toHaveBeenCalledTimes(1);
    const updater = mockSetValues.mock.calls[0][0] as (
      previous: WizardValues,
    ) => WizardValues;
    expect(updater(values)).toEqual({ ...values, featureType: 'LineString' });
  });

  it.each([
    { recreationType: 'OTHER', featureType: '' },
    { recreationType: 'SITE', featureType: 'LineString' },
    { recreationType: '', featureType: '' },
  ])(
    'does not infer a feature type for $recreationType with $featureType',
    (preset) => {
      render(
        <SpatialSubmissionFormFields
          {...defaultProps}
          values={{ ...DEFAULT_WIZARD_VALUES, ...preset }}
          recreationTypeOptions={[
            { id: 'SITE', label: 'Recreation Site' },
            { id: 'OTHER', label: 'Other type' },
          ]}
        />,
      );

      expect(mockSetValues).not.toHaveBeenCalled();
    },
  );

  it('suppresses missing district validation in edit mode only', () => {
    mockHasMissingField.mockReturnValue(true);
    render(<SpatialSubmissionFormFields {...defaultProps} editMode />);

    expect(screen.getByLabelText('Natural resource district')).not.toHaveClass(
      'is-invalid',
    );
    expect(screen.getByLabelText('Recreation district')).not.toHaveClass(
      'is-invalid',
    );
    for (const label of [
      'Recreation type',
      'Feature type',
      'Submitter name',
      'Email address',
    ]) {
      expect(screen.getByLabelText(label)).toHaveClass('is-invalid');
    }
  });

  it('displays feature type options', () => {
    render(<SpatialSubmissionFormFields {...defaultProps} />);

    expect(screen.getByRole('option', { name: 'Linear' })).toBeDefined();
    expect(screen.getByRole('option', { name: 'Polygon' })).toBeDefined();
  });

  it('updates feature type when selected', () => {
    render(<SpatialSubmissionFormFields {...defaultProps} />);

    const select = screen.getByLabelText('Feature type');
    fireEvent.change(select, { target: { value: 'Polygon' } });

    expect(mockSetValues).toHaveBeenCalled();
  });

  it('updates recreation name when entered', () => {
    render(<SpatialSubmissionFormFields {...defaultProps} />);

    const input = screen.getByLabelText('Recreation name');
    fireEvent.change(input, { target: { value: 'Test Recreation' } });

    expect(mockSetValues).toHaveBeenCalled();
  });

  it('updates email when entered', () => {
    render(<SpatialSubmissionFormFields {...defaultProps} />);

    const input = screen.getByLabelText('Email address');
    fireEvent.change(input, { target: { value: 'test@example.com' } });

    expect(mockSetMetadata).toHaveBeenCalledWith('email', 'test@example.com');
  });

  it('updates submitter name when entered', () => {
    render(<SpatialSubmissionFormFields {...defaultProps} />);

    const input = screen.getByLabelText('Submitter name');
    fireEvent.change(input, { target: { value: 'Test User' } });

    expect(mockSetMetadata).toHaveBeenCalledWith('contactName', 'Test User');
  });

  it('updates natural resource district when selected', () => {
    render(<SpatialSubmissionFormFields {...defaultProps} />);

    const select = screen.getByLabelText('Natural resource district');
    fireEvent.change(select, { target: { value: 'DCC' } });

    expect(mockSetMetadata).toHaveBeenCalledWith('districtCode', 'DCC');
  });

  it('updates recreation district when selected', () => {
    render(<SpatialSubmissionFormFields {...defaultProps} />);

    const select = screen.getByLabelText('Recreation district');
    fireEvent.change(select, { target: { value: 'RDCC' } });

    expect(mockSetMetadata).toHaveBeenCalledWith('recreationDistrict', 'RDCC');
  });

  it('disables district selects when loading', () => {
    const props = { ...defaultProps, areDistrictOptionsLoading: true };
    render(<SpatialSubmissionFormFields {...props} />);

    const nrdSelect = screen.getByLabelText(
      'Natural resource district',
    ) as HTMLSelectElement;
    const rdSelect = screen.getByLabelText(
      'Recreation district',
    ) as HTMLSelectElement;

    expect(nrdSelect).toHaveAttribute('disabled');
    expect(rdSelect).toHaveAttribute('disabled');
  });

  it('shows loading text for recreation type when options are empty', () => {
    const props = {
      ...defaultProps,
      recreationTypeOptions: [],
    };
    render(<SpatialSubmissionFormFields {...props} />);

    expect(screen.getByText('Loading recreation types...')).toBeDefined();
  });

  it('shows loading text for districts when loading', () => {
    const props = { ...defaultProps, areDistrictOptionsLoading: true };
    render(<SpatialSubmissionFormFields {...props} />);

    const options = screen.getAllByText('Loading districts...');
    expect(options.length).toBeGreaterThan(0);
  });

  it('disables validate button when request is created', () => {
    const props = { ...defaultProps, requestCreated: true };
    render(<SpatialSubmissionFormFields {...props} />);

    const validateBtn = screen.getByRole('button', { name: 'Validate' });
    expect(validateBtn).toHaveAttribute('disabled');
  });

  it('displays file accept attribute correctly', () => {
    render(<SpatialSubmissionFormFields {...defaultProps} />);

    const fileInput = screen.getByLabelText('Spatial file') as HTMLInputElement;
    expect(fileInput).toHaveAttribute(
      'accept',
      '.zip,.shp,.dbf,.shx,.prj,.cpg',
    );
  });

  it('displays file multiple attribute', () => {
    render(<SpatialSubmissionFormFields {...defaultProps} />);

    const fileInput = screen.getByLabelText('Spatial file') as HTMLInputElement;
    expect(fileInput).toHaveAttribute('multiple');
  });

  it('displays shapefile upload help text', () => {
    render(<SpatialSubmissionFormFields {...defaultProps} />);

    expect(
      screen.getByText(
        'Upload either one .zip shapefile bundle or matching .shp, .dbf, .shx files (optional .prj/.cpg).',
      ),
    ).toBeDefined();
  });

  it('displays selected spatial file names when provided', () => {
    const props = {
      ...defaultProps,
      selectedFiles: [
        new File(['shp'], 'trail.shp', { type: 'application/octet-stream' }),
        new File(['dbf'], 'trail.dbf', { type: 'application/octet-stream' }),
        new File(['shx'], 'trail.shx', { type: 'application/octet-stream' }),
      ],
    };
    render(<SpatialSubmissionFormFields {...props} />);

    expect(screen.getByText('trail')).toBeDefined();
    expect(screen.getByText('trail.shp')).toBeDefined();
    expect(screen.getByText('trail.dbf')).toBeDefined();
    expect(screen.getByText('trail.shx')).toBeDefined();
  });

  it('formats selected file sizes in KB for larger files', () => {
    const largerFile = new File(['shp'], 'trail.shp', {
      type: 'application/octet-stream',
    });
    Object.defineProperty(largerFile, 'size', {
      value: 2048,
      configurable: true,
    });

    render(
      <SpatialSubmissionFormFields
        {...defaultProps}
        selectedFiles={[largerFile]}
      />,
    );

    expect(screen.getByText('2.0 KB')).toBeDefined();
  });

  it('falls back to district abbreviation when option label is empty', () => {
    render(
      <SpatialSubmissionFormFields
        {...defaultProps}
        naturalResourceDistrictOptions={[{ id: 'DCC', label: '   ' }]}
      />,
    );

    expect(screen.getByRole('option', { name: 'DCC' })).toBeDefined();
  });

  it('calls onRemoveSelectedFile when a selected file is removed', () => {
    const onRemoveSelectedFile = vi.fn();
    const selectedFile = new File(['shp'], 'trail.shp', {
      type: 'application/octet-stream',
    });

    render(
      <SpatialSubmissionFormFields
        {...defaultProps}
        selectedFiles={[selectedFile]}
        onRemoveSelectedFile={onRemoveSelectedFile}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Remove trail.shp' }));
    expect(onRemoveSelectedFile).toHaveBeenCalledWith('trail.shp');
  });

  it('displays validation feedback for missing required fields', () => {
    mockHasMissingField.mockReturnValue(true);
    render(<SpatialSubmissionFormFields {...defaultProps} />);

    const feedbackItems = screen.getAllByText('This is required.');
    expect(feedbackItems.length).toBeGreaterThan(0);
  });

  it('renders with populated values', () => {
    const populatedValues: WizardValues = {
      ...DEFAULT_WIZARD_VALUES,
      recreationName: 'Test Park',
      recreationType: 'SIT',
      featureType: 'Polygon',
      metadata: {
        ...DEFAULT_WIZARD_VALUES.metadata,
        email: 'user@example.com',
        contactName: 'John Doe',
        districtCode: 'DCC',
        recreationDistrict: 'RDCC',
        licenseRecNumber: 'REC123',
      },
    };

    const props = { ...defaultProps, values: populatedValues };
    render(<SpatialSubmissionFormFields {...props} />);

    expect(
      (screen.getByLabelText('Recreation name') as HTMLInputElement).value,
    ).toBe('Test Park');
    expect(
      (screen.getByLabelText('Email address') as HTMLInputElement).value,
    ).toBe('user@example.com');
    expect(
      (screen.getByLabelText('Submitter name') as HTMLInputElement).value,
    ).toBe('John Doe');
  });

  it('renders compact geospatial variant fields and cancel action', () => {
    const onCancel = vi.fn();
    render(
      <SpatialSubmissionFormFields
        {...defaultProps}
        variant="geospatial"
        onCancel={onCancel}
      />,
    );

    expect(screen.queryByText('Recreation information')).toBeNull();
    expect(screen.queryByLabelText('Recreation name')).toBeNull();
    expect(screen.queryByLabelText('Natural resource district')).toBeNull();
    expect(screen.queryByLabelText('Recreation district')).toBeNull();
    expect(screen.getByText('Upload spatial file (.zip)')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('groups recreation types by polygon and linear labels with ungrouped fallback', () => {
    render(
      <SpatialSubmissionFormFields
        {...defaultProps}
        recreationTypeOptions={[
          { id: 'SIT', label: 'Recreation Site' },
          { id: 'RTE', label: 'Recreation trail established' },
          { id: 'OTH', label: 'Other type' },
        ]}
      />,
    );

    expect(screen.getByRole('group', { name: 'Polygon' })).toBeDefined();
    expect(screen.getByRole('group', { name: 'Linear' })).toBeDefined();
    expect(screen.getByRole('option', { name: 'Other type' })).toBeDefined();
  });
});

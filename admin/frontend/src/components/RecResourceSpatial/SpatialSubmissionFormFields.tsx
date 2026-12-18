import { useEffect } from 'react';
import type { ChangeEvent, Dispatch, SetStateAction } from 'react';
import { Button, Col, Form, Spinner } from 'react-bootstrap';
import { FEATURE_TYPE_OPTIONS } from './SpatialSubmissionSection.constants';
import type {
  RequiredFieldKey,
  SpatialOption,
  WizardValues,
} from './SpatialSubmissionSection.types';
import type { SubmissionMetadata } from './spatialSubmissionUtils';

const POLYGON_RECREATION_TYPES = [
  { id: 'IF', labels: ['Interpretive forest'] },
  { id: 'RR', labels: ['Recreation Reserve'] },
  { id: 'SIT', labels: ['Recreation Site'] },
  { id: 'TRB', labels: ['Trail based recreation area'] },
] as const;

const LINEAR_RECREATION_TYPES = [
  { id: 'IFT', labels: ['Interpretive forest trail'] },
  {
    id: 'RTE',
    labels: ['Recreation trail established', 'Rec trail established'],
  },
  { id: 'RTR', labels: ['Recreation trail reserve'] },
  { id: 'TBL', labels: ['Trail based recreation linear'] },
] as const;

const normalizeOptionLabel = (label?: string | null): string =>
  (label ?? '').trim().toLowerCase();

const getDistrictOptionLabel = (district: SpatialOption): string => {
  const label = district.label?.trim() ?? '';
  const abbreviation = district.id?.trim() ?? '';

  if (label && abbreviation) {
    return `${label} (${abbreviation})`;
  }

  return label || abbreviation;
};

interface SpatialSubmissionFormFieldsProps {
  values: WizardValues;
  setValues: Dispatch<SetStateAction<WizardValues>>;
  setMetadata: (name: keyof SubmissionMetadata, value: string) => void;
  hasMissingField: (field: RequiredFieldKey) => boolean;
  recreationTypeOptions: SpatialOption[];
  naturalResourceDistrictOptions?: SpatialOption[];
  recreationDistrictOptions?: SpatialOption[];
  areDistrictOptionsLoading?: boolean;
  requestCreated: boolean;
  isProcessing: boolean;
  onSpatialFilesChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onValidateSpatialFile: () => void;
  selectedFiles?: File[];
  onClearSelectedFiles?: () => void;
  onRemoveSelectedFile?: (fileName: string) => void;
  variant?: 'full' | 'geospatial';
  editMode?: boolean;
  showCreateHeading?: boolean;
  onCancel?: () => void;
}

export const SpatialSubmissionFormFields = ({
  values,
  setValues,
  setMetadata,
  hasMissingField,
  recreationTypeOptions,
  naturalResourceDistrictOptions,
  recreationDistrictOptions,
  areDistrictOptionsLoading,
  requestCreated,
  isProcessing,
  onSpatialFilesChange,
  onValidateSpatialFile,
  selectedFiles = [],
  onClearSelectedFiles,
  onRemoveSelectedFile,
  variant = 'full',
  editMode = false,
  showCreateHeading = false,
  onCancel,
}: SpatialSubmissionFormFieldsProps) => {
  const isGeospatialVariant = variant === 'geospatial';
  const normalizedNaturalResourceDistrictOptions =
    naturalResourceDistrictOptions ?? [];
  const normalizedRecreationDistrictOptions = recreationDistrictOptions ?? [];
  const isDistrictOptionsLoading = areDistrictOptionsLoading ?? false;
  const groupedOptionLookup = new Set<string>();
  const findGroupedOptions = (
    types: readonly { id: string; labels: readonly string[] }[],
  ) =>
    types.flatMap(({ id, labels }) => {
      const match =
        recreationTypeOptions.find((option) => option.id === id) ??
        recreationTypeOptions.find((option) =>
          labels.some(
            (label) =>
              normalizeOptionLabel(option.label) ===
              normalizeOptionLabel(label),
          ),
        );
      if (match?.id) {
        groupedOptionLookup.add(match.id);
      }
      return match ? [match] : [];
    });
  const polygonOptions = findGroupedOptions(POLYGON_RECREATION_TYPES);
  const linearOptions = findGroupedOptions(LINEAR_RECREATION_TYPES);

  const ungroupedOptions = recreationTypeOptions.filter(
    (option) => !option.id || !groupedOptionLookup.has(option.id),
  );
  const polygonOptionIds = new Set(
    polygonOptions.map((option) => option.id).filter(Boolean) as string[],
  );
  const linearOptionIds = new Set(
    linearOptions.map((option) => option.id).filter(Boolean) as string[],
  );

  const resolveFeatureTypeForRecreationType = (recreationTypeId: string) => {
    if (!recreationTypeId) {
      return '';
    }
    if (polygonOptionIds.has(recreationTypeId)) {
      return 'Polygon';
    }
    if (linearOptionIds.has(recreationTypeId)) {
      return 'LineString';
    }
    return null;
  };

  const inferredFeatureType = resolveFeatureTypeForRecreationType(
    values.recreationType,
  );

  useEffect(() => {
    if (values.featureType || !values.recreationType) {
      return;
    }

    if (!inferredFeatureType) {
      return;
    }

    setValues((prev) =>
      prev.featureType || prev.recreationType !== values.recreationType
        ? prev
        : { ...prev, featureType: inferredFeatureType },
    );
  }, [
    setValues,
    values.featureType,
    values.recreationType,
    inferredFeatureType,
  ]);
  const selectedGroupName =
    selectedFiles[0]?.name.replace(/\.[^.]+$/, '') ?? 'Selected files';
  const formatFileSize = (sizeInBytes: number) => {
    if (sizeInBytes < 1024) {
      return `${sizeInBytes} B`;
    }
    return `${(sizeInBytes / 1024).toFixed(1)} KB`;
  };
  const getFileExtension = (fileName: string) => {
    const extension = fileName.split('.').pop()?.toLowerCase();
    return extension ? `.${extension}` : 'file';
  };

  return (
    <>
      {!isGeospatialVariant ? (
        <Col xs={12}>
          <h4 className={showCreateHeading ? 'mb-0' : 'mb-0 mt-2'}>
            Recreation information
          </h4>
        </Col>
      ) : null}

      {!isGeospatialVariant ? (
        <Col xs={12} md={6}>
          <Form.Group>
            <Form.Label>Recreation name (Optional)</Form.Label>
            <Form.Control
              aria-label="Recreation name"
              value={values.recreationName}
              placeholder="Optional"
              onChange={(e) =>
                setValues((prev) => ({
                  ...prev,
                  recreationName: e.target.value,
                }))
              }
            />
          </Form.Group>
        </Col>
      ) : null}

      <Col xs={12} md={6}>
        <Form.Group>
          <Form.Label>Recreation type</Form.Label>
          <Form.Select
            aria-label="Recreation type"
            required
            isInvalid={hasMissingField('recreationType')}
            value={values.recreationType}
            onChange={(e) => {
              const nextRecreationType = e.target.value;
              const nextFeatureType =
                resolveFeatureTypeForRecreationType(nextRecreationType);

              setValues((prev) => ({
                ...prev,
                recreationType: nextRecreationType,
                featureType:
                  nextFeatureType === null ? prev.featureType : nextFeatureType,
              }));
            }}
          >
            <option value="">
              {recreationTypeOptions.length
                ? 'Select recreation type'
                : 'Loading recreation types...'}
            </option>
            {polygonOptions.length ? (
              <optgroup label="Polygon">
                {polygonOptions.map((typeOption) => (
                  <option key={typeOption.id} value={typeOption.id}>
                    {typeOption.label}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {linearOptions.length ? (
              <optgroup label="Linear">
                {linearOptions.map((typeOption) => (
                  <option key={typeOption.id} value={typeOption.id}>
                    {typeOption.label}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {ungroupedOptions.map((typeOption) => (
              <option key={typeOption.id} value={typeOption.id}>
                {typeOption.label}
              </option>
            ))}
          </Form.Select>
          <Form.Control.Feedback type="invalid">
            This is required.
          </Form.Control.Feedback>
        </Form.Group>
      </Col>

      <Col xs={12} md={6}>
        <Form.Group>
          <Form.Label>Feature type</Form.Label>
          <Form.Select
            aria-label="Feature type"
            required
            isInvalid={hasMissingField('featureType')}
            value={values.featureType}
            onChange={(e) =>
              setValues((prev) => ({
                ...prev,
                featureType: e.target.value,
              }))
            }
          >
            <option value="">Select feature type</option>
            {FEATURE_TYPE_OPTIONS.map((typeOption) => (
              <option key={typeOption.value} value={typeOption.value}>
                {typeOption.label}
              </option>
            ))}
          </Form.Select>
          <Form.Control.Feedback type="invalid">
            This is required.
          </Form.Control.Feedback>
        </Form.Group>
      </Col>

      {!isGeospatialVariant ? (
        <Col xs={12} md={6}>
          <Form.Group>
            <Form.Label>Natural resource district</Form.Label>
            <Form.Select
              aria-label="Natural resource district"
              disabled={isDistrictOptionsLoading}
              required
              isInvalid={hasMissingField('districtCode') && !editMode}
              value={values.metadata.districtCode}
              onChange={(e) => setMetadata('districtCode', e.target.value)}
            >
              <option value="">
                {isDistrictOptionsLoading
                  ? 'Loading districts...'
                  : 'Select district'}
              </option>
              {normalizedNaturalResourceDistrictOptions.map((district) => (
                <option key={district.id ?? district.label} value={district.id}>
                  {getDistrictOptionLabel(district)}
                </option>
              ))}
            </Form.Select>
            <Form.Control.Feedback type="invalid">
              This is required.
            </Form.Control.Feedback>
          </Form.Group>
        </Col>
      ) : null}

      {!isGeospatialVariant ? (
        <Col xs={12} md={6}>
          <Form.Group>
            <Form.Label>Recreation district</Form.Label>
            <Form.Select
              aria-label="Recreation district"
              disabled={isDistrictOptionsLoading}
              required
              isInvalid={hasMissingField('recreationDistrict') && !editMode}
              value={values.metadata.recreationDistrict}
              onChange={(e) =>
                setMetadata('recreationDistrict', e.target.value)
              }
            >
              <option value="">
                {isDistrictOptionsLoading
                  ? 'Loading districts...'
                  : 'Select district'}
              </option>
              {normalizedRecreationDistrictOptions.map((district) => (
                <option key={district.id ?? district.label} value={district.id}>
                  {getDistrictOptionLabel(district)}
                </option>
              ))}
            </Form.Select>
            <Form.Control.Feedback type="invalid">
              This is required.
            </Form.Control.Feedback>
          </Form.Group>
        </Col>
      ) : null}

      <Col xs={12} md={6}>
        <Form.Group>
          <Form.Label>Rec #</Form.Label>
          <Form.Control
            aria-readonly={true}
            aria-label="REC#"
            disabled={true}
            readOnly
            value={values.metadata.licenseRecNumber}
          />
        </Form.Group>
      </Col>

      <Col xs={12} md={6}>
        <Form.Group>
          <Form.Label>Coordinate system</Form.Label>
          <Form.Control
            aria-readonly={true}
            aria-label="Coordinate system"
            value={values.targetCrs}
            readOnly
            disabled={true}
          ></Form.Control>
        </Form.Group>
      </Col>

      {!isGeospatialVariant ? (
        <Col xs={12}>
          <h4 className="mb-0 mt-3">Contact information</h4>
        </Col>
      ) : null}

      <Col xs={12} md={6}>
        <Form.Group>
          <Form.Label>Submitter name</Form.Label>
          <Form.Control
            aria-label="Submitter name"
            required
            isInvalid={hasMissingField('contactName')}
            value={values.metadata.contactName}
            onChange={(e) => setMetadata('contactName', e.target.value)}
          />
          <Form.Control.Feedback type="invalid">
            This is required.
          </Form.Control.Feedback>
        </Form.Group>
      </Col>

      <Col xs={12} md={6}>
        <Form.Group>
          <Form.Label>Email address</Form.Label>
          <Form.Control
            aria-label="Email address"
            type="email"
            required
            isInvalid={hasMissingField('email')}
            value={values.metadata.email}
            onChange={(e) => setMetadata('email', e.target.value)}
          />
          <Form.Control.Feedback type="invalid">
            This is required.
          </Form.Control.Feedback>
        </Form.Group>
      </Col>

      {!isGeospatialVariant ? (
        <Col xs={12}>
          <h4 className="mb-0 mt-3">Upload spatial file</h4>
        </Col>
      ) : null}

      <Col xs={12}>
        <Form.Group>
          <Form.Label>
            {isGeospatialVariant ? 'Upload spatial file (.zip)' : 'Select file'}
          </Form.Label>
          <Form.Control
            aria-label="Spatial file"
            type="file"
            accept=".zip,.shp,.dbf,.shx,.prj,.cpg"
            multiple
            onChange={onSpatialFilesChange}
            disabled={requestCreated}
          />
          <Form.Text muted>
            Upload either one .zip shapefile bundle or matching .shp, .dbf, .shx
            files (optional .prj/.cpg).
          </Form.Text>
          {selectedFiles.length ? (
            <div className="spatial-submission-section__file-list mt-2">
              <div className="spatial-submission-section__file-list-header">
                <strong>{selectedGroupName}</strong>
                {onClearSelectedFiles ? (
                  <button
                    type="button"
                    className="spatial-submission-section__file-list-action"
                    onClick={onClearSelectedFiles}
                  >
                    Clear all
                  </button>
                ) : null}
              </div>
              {selectedFiles.map((file) => (
                <div
                  key={`${file.name}-${file.size}`}
                  className="spatial-submission-section__file-list-row"
                >
                  <span className="spatial-submission-section__file-ext">
                    {getFileExtension(file.name)}
                  </span>
                  <span className="spatial-submission-section__file-name">
                    {file.name}
                  </span>
                  <span className="spatial-submission-section__file-size">
                    {formatFileSize(file.size)}
                  </span>
                  {onRemoveSelectedFile ? (
                    <button
                      type="button"
                      className="spatial-submission-section__file-remove"
                      onClick={() => onRemoveSelectedFile(file.name)}
                      aria-label={`Remove ${file.name}`}
                    >
                      x
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </Form.Group>
      </Col>

      <Col xs={12} className="spatial-submission-section__actions mt-4">
        <Button
          variant="primary"
          className="spatial-submission-section__validate-button"
          disabled={isProcessing || requestCreated}
          onClick={onValidateSpatialFile}
        >
          {isProcessing ? (
            <>
              <Spinner as="span" size="sm" className="me-2" />
              Validating...
            </>
          ) : (
            'Validate'
          )}
        </Button>
        {onCancel ? (
          <Button
            variant="outline-primary"
            className="spatial-submission-section__cancel-button"
            onClick={onCancel}
          >
            Cancel
          </Button>
        ) : null}
      </Col>
    </>
  );
};

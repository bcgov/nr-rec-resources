import { IconProp } from '@fortawesome/fontawesome-svg-core';
import { faCircleInfo } from '@fortawesome/pro-regular-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Alert, Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import { MAX_SECTION_ID_LENGTH } from './spatialSubmission.constants';
import { SpatialSubmissionMap } from './SpatialSubmissionMap';
import type { FeatureSectionId } from './spatialSubmissionUtils';
import type { SpatialFeatureCollection } from './spatialSubmission.types';
import { Checkbox } from '@bcgov/design-system-react-components';
import { useState } from 'react';

interface SpatialSubmissionPreviewProps {
  editableFeatureCollection: SpatialFeatureCollection | null;
  requiresSectionIds: boolean;
  featureSectionIds: FeatureSectionId[];
  existingSectionIds: string[];
  selectedFeatureIndex: number | null;
  setSelectedFeatureIndex: (index: number | null) => void;
  selectedSectionFeature: FeatureSectionId | null;
  onSectionIdChange: (nextSectionId: string) => void;
  canCreateRequest: boolean;
  isCreatingRequest: boolean;
  requestCreated: boolean;
  onCreateRequest: () => void;
  onSectionActionChange: (
    featureIndex: number,
    action: 'NEW' | 'AMEND' | 'RETIRE',
  ) => void;
  onMultipleSectionActionChange: (
    selectedIndexes: Set<number>,
    action: 'NEW' | 'AMEND' | 'RETIRE',
  ) => void;
}

export const SpatialSubmissionPreview = ({
  editableFeatureCollection,
  requiresSectionIds,
  featureSectionIds,
  existingSectionIds,
  selectedFeatureIndex,
  setSelectedFeatureIndex,
  selectedSectionFeature,
  onSectionIdChange,
  canCreateRequest,
  isCreatingRequest,
  requestCreated,
  onCreateRequest,
  onSectionActionChange,
  onMultipleSectionActionChange,
}: SpatialSubmissionPreviewProps) => {
  const [selectedFeatureIndices, setSelectedFeatureIndices] = useState<
    Set<number>
  >(new Set());
  if (!editableFeatureCollection?.features?.length) {
    return null;
  }

  const checkNewFeature = (featureSectionId: FeatureSectionId | null) => {
    return !existingSectionIds.includes(
      featureSectionId ? (featureSectionId.sectionId ?? '') : '',
    );
  };

  const handleFeatureSelection = (featureIndex: number, value: boolean) => {
    const indexes = [...selectedFeatureIndices];
    if (value) {
      indexes.push(featureIndex);
    } else {
      const index = indexes.indexOf(featureIndex);
      if (index !== -1) {
        indexes.splice(index, 1);
      }
    }
    setSelectedFeatureIndex(
      featureIndex === selectedFeatureIndex ? null : featureIndex,
    );
    setSelectedFeatureIndices(new Set(indexes));
  };

  const handleSelectAll = (value: boolean) => {
    if (value) {
      setSelectedFeatureIndices(
        new Set(editableFeatureCollection?.features?.map((_, i) => i) || []),
      );
    } else {
      setSelectedFeatureIndices(new Set());
    }
  };

  const isMultipleSelectionEnabled = selectedFeatureIndices.size > 0;

  const getMultipleSectionIds = (
    selectedFeatureIndices: Set<number>,
    featureSectionIds: FeatureSectionId[],
  ): string => {
    const ids: string[] = [];

    selectedFeatureIndices.forEach((index) => {
      if (index >= 0 && index < featureSectionIds.length) {
        const s = featureSectionIds[index];
        if (s !== undefined && s !== null && s.sectionId) {
          ids.push(s.sectionId);
        }
      }
    });

    return ids.join(', ');
  };

  return (
    <>
      <Form.Label>Spatial preview</Form.Label>
      {requiresSectionIds && featureSectionIds.length > 0 && (
        <Alert
          className="mt-3 mb-0 spatial-submission-section__info-alert"
          variant="light"
        >
          <FontAwesomeIcon
            icon={faCircleInfo as IconProp}
            aria-hidden="true"
            className="spatial-submission-section__info-alert-icon"
          />
          <span className="spatial-submission-section__info-alert-text">
            Click a section in the list or on the map to rename it before
            creating the request.
          </span>
        </Alert>
      )}

      <Col xs={12} className="mt-3 mb-3">
        {featureSectionIds.length > 0 && (
          <div
            style={{
              padding: '12px',
              borderRadius: '4px',
            }}
          >
            <Row className="g-3 align-items-end">
              <Col xs={12} lg={5} className="d-flex align-items-center">
                <div className="fw-semibold mb-2">
                  Sections ({featureSectionIds.length}){' '}
                </div>
                <div className="ms-2 mb-2 d-flex align-items-center">
                  <Checkbox
                    id="select-all"
                    onChange={(value: boolean) => handleSelectAll(value)}
                  ></Checkbox>{' '}
                  Select all
                </div>
              </Col>
              <Col xs={12} lg={7}>
                {(selectedSectionFeature || isMultipleSelectionEnabled) && (
                  <div className="fw-semibold mb-2">
                    Section ID{isMultipleSelectionEnabled && 's'}
                  </div>
                )}
              </Col>
            </Row>
            <Row className="g-3">
              <Col xs={12} lg={5}>
                <Card>
                  <div
                    className="list-group"
                    style={{ maxHeight: '280px', overflowY: 'auto' }}
                  >
                    {featureSectionIds.map((featureSectionId) => {
                      const isSelected = isMultipleSelectionEnabled
                        ? selectedFeatureIndices.has(
                            featureSectionId.featureIndex - 1,
                          )
                        : selectedFeatureIndex ===
                          featureSectionId.featureIndex - 1;
                      const sectionLabel =
                        featureSectionId.sectionId?.trim() ||
                        `Feature #${featureSectionId.featureIndex}`;

                      const isNewFeature = checkNewFeature(featureSectionId);

                      return (
                        <div
                          className="d-flex align-items-center"
                          key={`section-feature-container-${featureSectionId.featureIndex}`}
                        >
                          <div className="ms-2">
                            <Checkbox
                              data-testid={`select-feature-${featureSectionId.featureIndex}`}
                              isDisabled={isNewFeature}
                              isSelected={isSelected}
                              onChange={(value: boolean) =>
                                handleFeatureSelection(
                                  featureSectionId.featureIndex - 1,
                                  value,
                                )
                              }
                            ></Checkbox>
                          </div>
                          <button
                            key={`section-feature-${featureSectionId.featureIndex}`}
                            type="button"
                            className={`list-group-item list-group-item-action${
                              isSelected ? ' active' : ''
                            }`}
                            onClick={() =>
                              setSelectedFeatureIndex(
                                featureSectionId.featureIndex - 1,
                              )
                            }
                          >
                            <div className="fw-semibold">
                              {sectionLabel}
                              <span
                                className={`badge badge-${featureSectionId.editAction?.toLowerCase() || 'new'}`}
                              >
                                {featureSectionId.editAction === 'NEW' ||
                                featureSectionId.editAction === null
                                  ? 'New'
                                  : featureSectionId.editAction === 'AMEND'
                                    ? 'Amend'
                                    : 'Retire'}
                              </span>
                            </div>
                            <div
                              className={
                                isSelected
                                  ? 'text-white-50 small'
                                  : 'text-muted small'
                              }
                            >
                              Feature #{featureSectionId.featureIndex}
                            </div>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              </Col>
              <Col xs={12} lg={7}>
                {(selectedSectionFeature || isMultipleSelectionEnabled) && (
                  <Form.Group>
                    <Form.Control
                      aria-label="Section ID / name"
                      value={
                        isMultipleSelectionEnabled
                          ? getMultipleSectionIds(
                              selectedFeatureIndices,
                              featureSectionIds,
                            )
                          : selectedSectionFeature
                            ? (selectedSectionFeature.sectionId ?? '')
                            : ''
                      }
                      onChange={(event) =>
                        onSectionIdChange(event.target.value)
                      }
                      placeholder="Enter a unique section name"
                      maxLength={MAX_SECTION_ID_LENGTH}
                    />
                    {(!checkNewFeature(selectedSectionFeature) ||
                      isMultipleSelectionEnabled) && (
                      <>
                        <div className="fw-semibold my-2">Action</div>
                        <Form.Select
                          aria-label="Select action for the selected feature"
                          value={
                            isMultipleSelectionEnabled
                              ? ''
                              : (selectedSectionFeature?.editAction ?? '')
                          }
                          required
                          onChange={(event) =>
                            isMultipleSelectionEnabled
                              ? onMultipleSectionActionChange(
                                  selectedFeatureIndices,
                                  event.target.value as
                                    | 'NEW'
                                    | 'AMEND'
                                    | 'RETIRE',
                                )
                              : selectedSectionFeature
                                ? onSectionActionChange(
                                    selectedSectionFeature.featureIndex,
                                    event.target.value as
                                      | 'NEW'
                                      | 'AMEND'
                                      | 'RETIRE',
                                  )
                                : undefined
                          }
                        >
                          {isMultipleSelectionEnabled && (
                            <option value="" disabled>
                              Select action for selected features
                            </option>
                          )}
                          <option value="AMEND">Amend</option>
                          <option value="RETIRE">Retire</option>
                        </Form.Select>
                      </>
                    )}
                  </Form.Group>
                )}
              </Col>
            </Row>
          </div>
        )}

        {editableFeatureCollection?.features?.length > 0 &&
          requiresSectionIds &&
          featureSectionIds.length === 0 && (
            <Alert variant="warning" className="mb-0">
              No section features were available to edit.
            </Alert>
          )}
      </Col>

      <SpatialSubmissionMap
        features={editableFeatureCollection.features}
        selectedFeatureIndex={selectedFeatureIndex}
        onFeatureSelect={setSelectedFeatureIndex}
      />
      <Button
        className="spatial-submission-section__create-button mt-5"
        disabled={!canCreateRequest || isCreatingRequest || requestCreated}
        onClick={onCreateRequest}
      >
        {isCreatingRequest ? (
          <>
            <Spinner as="span" size="sm" className="me-2" />
            Creating request...
          </>
        ) : (
          'Create request'
        )}
      </Button>
    </>
  );
};

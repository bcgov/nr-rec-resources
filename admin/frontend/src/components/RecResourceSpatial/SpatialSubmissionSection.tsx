import { useMemo, useRef, useState } from 'react';
import { Col, Row } from 'react-bootstrap';
import { ROUTE_PATHS } from '@/constants/routes';
import { useAuthContext } from '@/contexts/AuthContext';
import { useGetRecreationResourceOptions } from '@/services/hooks/recreation-resource-admin/useGetRecreationResourceOptions';
import { useCreateRecreationResourceMapFeatures } from '@/services/hooks/recreation-resource-admin/useCreateRecreationResourceMapFeatures';
import { GetOptionsByTypesTypesEnum } from '@/services/recreation-resource-admin/apis/RecreationResourcesApi';
import {
  DEFAULT_SECTION_ID_FIELD_NAME,
  extractSectionIdDetails,
  getFeatureAreaHectares,
  prepareFeatureCollectionForSectionEditing,
  readSpatialFile,
  updateFeatureSectionId,
  validateGeometry,
  type FeatureSectionId,
  type SubmissionMetadata,
  type ValidationIssue,
} from './spatialSubmissionUtils';
import type { SpatialFeatureCollection } from './spatialSubmission.types';
import {
  DEFAULT_WIZARD_VALUES,
  REQUIRED_FIELD_LABELS,
} from './SpatialSubmissionSection.constants';
import {
  getMissingRequiredFields,
  requiresSectionIdsForFeatureCollection,
} from './SpatialSubmissionSection.helpers';
import { SpatialSubmissionFormFields } from './SpatialSubmissionFormFields';
import { SpatialSubmissionAlerts } from './SpatialSubmissionNotifications';
import { SpatialSubmissionPreview } from './SpatialSubmissionPreview';
import type {
  CreateStatus,
  RequiredFieldKey,
  SpatialSubmissionSectionProps,
  WizardValues,
} from './SpatialSubmissionSection.types';
import './SpatialSubmissionSection.scss';
import '@/pages/rec-resource-page/components/RecResourceGeospatialSection/ExhibitASection/ExhibitASection.scss';
import { useUpdateRecreationResourceMapFeatures } from '@/services/hooks/recreation-resource-admin/useUpdateRecreationResourceMapFeatures';

export const SpatialSubmissionSection = ({
  recResourceId,
  defaultRecreationTypeCode = '',
  defaultNaturalResourceDistrict = '',
  defaultRecreationDistrict = '',
  editMode = false,
  forceNewRequest = false,
  existingSectionIds = [],
  showCreateHeading = false,
  embeddedHeading = 'Create new',
  useGeospatialCompactForm = false,
  onCancel,
  onSubmissionResult,
}: SpatialSubmissionSectionProps) => {
  const { user, authService } = useAuthContext();
  const optionTypes = useMemo(
    () =>
      useGeospatialCompactForm
        ? [GetOptionsByTypesTypesEnum.ResourceType]
        : [
            GetOptionsByTypesTypesEnum.NaturalDistrict,
            GetOptionsByTypesTypesEnum.District,
            GetOptionsByTypesTypesEnum.ResourceType,
          ],
    [useGeospatialCompactForm],
  );
  const {
    data: districtOptionGroups,
    isLoading: areDistrictOptionsLoading,
    isError: areDistrictOptionsErrored,
  } = useGetRecreationResourceOptions(optionTypes);
  const [values, setValues] = useState<WizardValues>(() => ({
    ...DEFAULT_WIZARD_VALUES,
    recreationType: defaultRecreationTypeCode,
    metadata: {
      ...DEFAULT_WIZARD_VALUES.metadata,
      districtCode: defaultNaturalResourceDistrict,
      recreationDistrict: defaultRecreationDistrict,
      email: user?.email?.trim() ?? '',
      contactName: authService.getUserFullName().trim(),
      licenseRecNumber: recResourceId,
    },
  }));
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [createStatus, setCreateStatus] = useState<CreateStatus | null>(null);
  const [editableFeatureCollection, setEditableFeatureCollection] =
    useState<SpatialFeatureCollection | null>(null);
  const [validatedFeatureType, setValidatedFeatureType] = useState<
    string | null
  >(null);
  const [featureSectionIds, setFeatureSectionIds] = useState<
    FeatureSectionId[]
  >([]);
  const [sectionIdFieldName, setSectionIdFieldName] = useState<string | null>(
    null,
  );
  const [selectedFeatureIndex, setSelectedFeatureIndex] = useState<
    number | null
  >(null);
  const { mutateAsync: createMapFeatures, isPending: isCreatingRequest } =
    useCreateRecreationResourceMapFeatures();
  const { mutateAsync: updateMapFeatures, isPending: isUpdatingRequest } =
    useUpdateRecreationResourceMapFeatures();
  const submissionInFlightRef = useRef(false);
  const requestCreated = createStatus?.variant === 'success';
  const [hasValidateAttempted, setHasValidateAttempted] = useState(false);
  const [showValidationSuccessNotice, setShowValidationSuccessNotice] =
    useState(true);
  const [showDistrictOptionsNotice, setShowDistrictOptionsNotice] =
    useState(true);
  const shouldShowDistrictOptionsNotice =
    !useGeospatialCompactForm && showDistrictOptionsNotice;

  const optionGroupsByType = useMemo(() => {
    return new Map(
      (districtOptionGroups ?? []).map((group) => [group.type, group]),
    );
  }, [districtOptionGroups]);

  const naturalDistrictOptionsResponse = optionGroupsByType.get(
    GetOptionsByTypesTypesEnum.NaturalDistrict,
  );
  const recreationDistrictOptionsResponse = optionGroupsByType.get(
    GetOptionsByTypesTypesEnum.District,
  );
  const resourceTypeOptionsResponse = optionGroupsByType.get(
    GetOptionsByTypesTypesEnum.ResourceType,
  );

  const naturalResourceDistrictOptions = useMemo(
    () =>
      (naturalDistrictOptionsResponse?.options ?? []).filter((option) =>
        Boolean(option.label?.trim()),
      ),
    [naturalDistrictOptionsResponse],
  );

  const recreationDistrictOptions = useMemo(
    () =>
      (recreationDistrictOptionsResponse?.options ?? []).filter(
        (option) => !option.is_archived && Boolean(option.label?.trim()),
      ),
    [recreationDistrictOptionsResponse],
  );

  const recreationTypeOptions = useMemo(
    () =>
      (resourceTypeOptionsResponse?.options ?? []).filter((option) =>
        Boolean(option.label?.trim()),
      ),
    [resourceTypeOptionsResponse],
  );
  const requiredFields = useMemo<RequiredFieldKey[]>(
    () =>
      useGeospatialCompactForm
        ? ['recreationType', 'featureType', 'email', 'contactName']
        : [
            'recreationType',
            'featureType',
            'email',
            'contactName',
            'districtCode',
            'recreationDistrict',
          ],
    [useGeospatialCompactForm],
  );
  const missingRequiredFields = useMemo(
    () => getMissingRequiredFields(values, requiredFields),
    [requiredFields, values],
  );
  const shouldShowRequiredValidation =
    hasValidateAttempted && missingRequiredFields.length > 0;
  const hasMissingField = (field: RequiredFieldKey) =>
    shouldShowRequiredValidation && missingRequiredFields.includes(field);

  const requiresSectionIds = editableFeatureCollection
    ? requiresSectionIdsForFeatureCollection(editableFeatureCollection)
    : false;

  const resetSpatialPreviewState = () => {
    setEditableFeatureCollection(null);
    setValidatedFeatureType(null);
    setFeatureSectionIds([]);
    setSectionIdFieldName(null);
    setSelectedFeatureIndex(null);
  };

  const setMetadata = (name: keyof SubmissionMetadata, value: string) => {
    setValues((prev) => ({
      ...prev,
      metadata: { ...prev.metadata, [name]: value },
    }));
  };

  const handleSectionActionChange = (
    featureIndex: number,
    nextAction: 'NEW' | 'AMEND' | 'RETIRE',
  ) => {
    const nextFeatureSectionIds = featureSectionIds.map((featureSection) => {
      if (featureSection.featureIndex === featureIndex) {
        return { ...featureSection, editAction: nextAction };
      }
      return featureSection;
    });
    setFeatureSectionIds(nextFeatureSectionIds);
  };

  const handleMultipleSectionActionChange = (
    selectedIndexes: Set<number>,
    nextAction: 'NEW' | 'AMEND' | 'RETIRE',
  ) => {
    const nextFeatureSectionIds = [...featureSectionIds];
    selectedIndexes.forEach((index) => {
      if (index >= 0 && index < featureSectionIds.length) {
        featureSectionIds[index].editAction = nextAction;
      }
    });

    setFeatureSectionIds(nextFeatureSectionIds);
  };

  const handleSpatialFilesChange = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const nextFiles = Array.from(event.target.files ?? []);
    setSelectedFiles(nextFiles);
    resetSpatialPreviewState();
    setIssues([]);
    setCreateStatus(null);
  };

  const handleClearSelectedFiles = () => {
    setSelectedFiles([]);
    resetSpatialPreviewState();
    setIssues([]);
    setCreateStatus(null);
  };

  const handleRemoveSelectedFile = (fileName: string) => {
    setSelectedFiles((previousFiles) =>
      previousFiles.filter((file) => file.name !== fileName),
    );
    resetSpatialPreviewState();
    setIssues([]);
    setCreateStatus(null);
  };

  const validateFeatureCollection = (featureCollection: any) => {
    const requiresSectionIdsForUpload =
      requiresSectionIdsForFeatureCollection(featureCollection);
    const sectionIdDetails = requiresSectionIdsForUpload
      ? extractSectionIdDetails(featureCollection)
      : {
          fieldName: null,
          featureSectionIds: [],
          issues: [],
        };
    const nextIssues: ValidationIssue[] = [
      ...sectionIdDetails.issues,
      ...validateGeometry(featureCollection, {
        expectedSrsName: 'EPSG:3005',
        enforceExpectedSrsName: true,
        enforceLineDuplicateValidation: !editMode,
        expectedGeometryType: values.featureType as
          | 'Point'
          | 'LineString'
          | 'Polygon',
      }),
    ];

    setEditableFeatureCollection(featureCollection);
    setValidatedFeatureType(values.featureType);
    const nextFeatureSectionIds = sectionIdDetails.featureSectionIds.map(
      (f) => {
        const editAction =
          forceNewRequest || !existingSectionIds.includes(f.sectionId ?? '')
            ? ('NEW' as const)
            : ('AMEND' as const);

        return {
          featureIndex: f.featureIndex,
          sectionId: f.sectionId,
          editAction,
        };
      },
    ) as FeatureSectionId[];
    setFeatureSectionIds(nextFeatureSectionIds);
    setSectionIdFieldName(sectionIdDetails.fieldName);
    setSelectedFeatureIndex((current) => {
      if (!nextFeatureSectionIds.length) {
        return null;
      }

      if (
        current === null ||
        !nextFeatureSectionIds.some(
          (entry) => entry.featureIndex === current + 1,
        )
      ) {
        return nextFeatureSectionIds[0].featureIndex - 1;
      }

      return current;
    });
    setIssues(nextIssues);

    return nextIssues;
  };

  const handleValidateSpatialFile = async () => {
    setHasValidateAttempted(true);
    setIsProcessing(true);
    setCreateStatus(null);

    if (!selectedFiles.length) {
      resetSpatialPreviewState();
      setIssues([
        {
          type: 'GEOMETRY',
          severity: 'ERROR',
          message:
            'Please upload a .zip shapefile bundle or shapefile parts (.shp, .dbf, .shx with matching filenames).',
        },
      ]);
      setIsProcessing(false);
      return;
    }

    try {
      const featureCollection =
        editableFeatureCollection ??
        prepareFeatureCollectionForSectionEditing(
          await (
            readSpatialFile as (input: File | File[] | FileList) => Promise<any>
          )(selectedFiles),
        ).featureCollection;

      const nextIssues = validateFeatureCollection(featureCollection);

      const hasBlockingErrors = nextIssues.some(
        (issue) => issue.severity === 'ERROR',
      );

      if (hasBlockingErrors) {
        return;
      }

      setShowValidationSuccessNotice(true);
    } catch (error) {
      resetSpatialPreviewState();
      setIssues([
        {
          type: 'GEOMETRY',
          severity: 'ERROR',
          message:
            error instanceof Error
              ? `Unable to parse shapefile: ${error.message}`
              : 'Unable to parse shapefile.',
        },
      ]);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSectionIdChange = (nextSectionId: string) => {
    if (
      editableFeatureCollection === null ||
      selectedFeatureIndex === null ||
      selectedFeatureIndex < 0
    ) {
      return;
    }

    const nextFeatureCollection = updateFeatureSectionId(
      editableFeatureCollection,
      selectedFeatureIndex,
      sectionIdFieldName || DEFAULT_SECTION_ID_FIELD_NAME,
      nextSectionId,
    );

    setCreateStatus(null);
    validateFeatureCollection(nextFeatureCollection);
  };

  const trimFeatureSectionIdForPayload = (
    feature: any,
    index: number,
  ): { properties: Record<string, unknown>; sectionId: string | undefined } => {
    const featureSection = featureSectionIds.find(
      (entry) => entry.featureIndex === index + 1,
    );
    const trimmedSectionId = requiresSectionIds
      ? (featureSection?.sectionId?.trim() ?? undefined)
      : undefined;
    const nextProperties = { ...(feature.properties ?? {}) };

    if (requiresSectionIds) {
      nextProperties[sectionIdFieldName || DEFAULT_SECTION_ID_FIELD_NAME] =
        trimmedSectionId;
    }

    return {
      properties: nextProperties,
      sectionId: trimmedSectionId,
    };
  };

  const isRequestSubmitting = isCreatingRequest || isUpdatingRequest;

  const handleCreateRequest = async () => {
    if (submissionInFlightRef.current || isRequestSubmitting) {
      return;
    }

    setHasValidateAttempted(true);
    if (missingRequiredFields.length && !editMode) {
      setCreateStatus({
        variant: 'danger',
        message: `Please complete required fields: ${missingRequiredFields
          .map((field) => REQUIRED_FIELD_LABELS[field])
          .join(', ')}.`,
      });
      return;
    }

    if (
      !editableFeatureCollection?.features?.length ||
      validatedFeatureType !== values.featureType
    ) {
      setCreateStatus({
        variant: 'danger',
        message: 'Please validate a shapefile before creating the request.',
      });
      return;
    }

    try {
      submissionInFlightRef.current = true;
      setCreateStatus(null);
      const recResourceName = values.recreationName.trim();
      const submittedBy = values.metadata.contactName || values.metadata.email;

      if (editMode) {
        const mappedFeatures = requiresSectionIds
          ? featureSectionIds
              .map((featureSection) => {
                const featureIndex = featureSection.featureIndex - 1;
                const feature =
                  editableFeatureCollection.features[featureIndex];
                if (!feature) {
                  return null;
                }

                const trimmedFeatureSection = trimFeatureSectionIdForPayload(
                  feature,
                  featureIndex,
                );

                return {
                  geometry: feature.geometry,
                  properties: trimmedFeatureSection.properties,
                  sectionId: trimmedFeatureSection.sectionId,
                  featureAreaHectares: getFeatureAreaHectares(feature),
                  editAction: forceNewRequest
                    ? ('NEW' as const)
                    : (featureSection.editAction ?? 'NEW'),
                };
              })
              .filter(
                (entry): entry is NonNullable<typeof entry> => entry !== null,
              )
          : editableFeatureCollection.features.map(
              (feature: any, index: number) => {
                const trimmedFeatureSection = trimFeatureSectionIdForPayload(
                  feature,
                  index,
                );

                return {
                  geometry: feature.geometry,
                  properties: trimmedFeatureSection.properties,
                  sectionId: trimmedFeatureSection.sectionId,
                  featureAreaHectares: getFeatureAreaHectares(feature),
                  editAction: 'NEW' as const,
                };
              },
            );
        const payload = {
          recResourceId,
          newFeatures: mappedFeatures
            .filter((f) => f.editAction === 'NEW')
            .map((f) => ({
              geometry: f.geometry,
              properties: f.properties,
              sectionId: f.sectionId,
              featureAreaHectares: f.featureAreaHectares,
            })),
          amendedFeatures: mappedFeatures
            .filter((f) => f.editAction === 'AMEND')
            .map((f) => ({
              geometry: f.geometry,
              properties: f.properties,
              sectionId: f.sectionId,
              featureAreaHectares: f.featureAreaHectares,
            })),
          retiredFeatures: mappedFeatures
            .filter((f) => f.editAction === 'RETIRE')
            .map((f) => ({
              geometry: f.geometry,
              properties: f.properties,
              sectionId: f.sectionId,
              featureAreaHectares: f.featureAreaHectares,
            })),
          recreationTypeCode: values.recreationType || undefined,
          submittedBy: submittedBy || undefined,
        };
        await updateMapFeatures(payload);
      } else {
        await createMapFeatures({
          recResourceId,
          recResourceName: recResourceName || undefined,
          features: editableFeatureCollection.features.map(
            (feature: any, index: number) => {
              const trimmedFeatureSection = trimFeatureSectionIdForPayload(
                feature,
                index,
              );

              return {
                geometry: feature.geometry,
                properties: trimmedFeatureSection.properties,
                sectionId: trimmedFeatureSection.sectionId,
                featureAreaHectares: getFeatureAreaHectares(feature),
              };
            },
          ),
          recreationTypeCode: values.recreationType || undefined,
          naturalResourceDistrictCode:
            values.metadata.districtCode || undefined,
          recreationDistrictCode:
            values.metadata.recreationDistrict || undefined,
          submittedBy: submittedBy || undefined,
        });
      }

      const successMessage = 'Map feature request created successfully.';
      setCreateStatus({
        variant: 'success',
        message: successMessage,
      });
      onSubmissionResult?.({
        variant: 'success',
        message: successMessage,
      });

      if (onCancel) {
        onCancel();
      } else {
        window.location.assign(ROUTE_PATHS.REQUESTS);
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? `Unable to create request: ${error.message}`
          : 'Unable to create request.';
      setCreateStatus({
        variant: 'danger',
        message: errorMessage,
      });
      onSubmissionResult?.({
        variant: 'danger',
        message: errorMessage,
      });
    } finally {
      submissionInFlightRef.current = false;
    }
  };

  const hasAllRequiredFields = missingRequiredFields.length === 0 || editMode;
  const canCreateRequest =
    Boolean(editableFeatureCollection?.features?.length) &&
    validatedFeatureType === values.featureType &&
    hasAllRequiredFields &&
    !issues.some((issue) => issue.severity === 'ERROR');

  const getSelectedSectionFeature = () => {
    if (selectedFeatureIndex === null) {
      return null;
    }

    return (
      featureSectionIds.find(
        (featureSection) =>
          featureSection.featureIndex === selectedFeatureIndex + 1,
      ) ?? null
    );
  };
  const selectedSectionFeature = getSelectedSectionFeature();
  const hasValidationErrors = issues.some(
    (issue) => issue.severity === 'ERROR',
  );
  const hasValidationSuccessNotice =
    Boolean(editableFeatureCollection?.features?.length) &&
    validatedFeatureType === values.featureType &&
    issues.length === 0;

  return (
    <div
      className={`spatial-submission-section${showCreateHeading ? ' spatial-submission-section--embedded' : ''}`}
    >
      {showCreateHeading ? (
        <h3 className="mb-0">{embeddedHeading}</h3>
      ) : (
        <div className="exhibit-a-section__header">
          <h2 className="exhibit-a-section__title">Spatial submission</h2>
        </div>
      )}

      <div className="exhibit-a-section__grid">
        <SpatialSubmissionAlerts
          kind="notifications"
          hasValidationSuccessNotice={hasValidationSuccessNotice}
          showValidationSuccessNotice={showValidationSuccessNotice}
          onDismissValidationSuccessNotice={() =>
            setShowValidationSuccessNotice(false)
          }
          createStatus={createStatus}
          onDismissCreateStatus={() => setCreateStatus(null)}
          areDistrictOptionsErrored={areDistrictOptionsErrored}
          showDistrictOptionsNotice={shouldShowDistrictOptionsNotice}
          onDismissDistrictOptionsNotice={() =>
            setShowDistrictOptionsNotice(false)
          }
        />

        <Row className="gy-3">
          <SpatialSubmissionFormFields
            values={values}
            setValues={setValues}
            setMetadata={setMetadata}
            hasMissingField={hasMissingField}
            recreationTypeOptions={recreationTypeOptions}
            naturalResourceDistrictOptions={naturalResourceDistrictOptions}
            recreationDistrictOptions={recreationDistrictOptions}
            areDistrictOptionsLoading={areDistrictOptionsLoading}
            requestCreated={requestCreated}
            isProcessing={isProcessing}
            onSpatialFilesChange={handleSpatialFilesChange}
            onValidateSpatialFile={handleValidateSpatialFile}
            selectedFiles={selectedFiles}
            onClearSelectedFiles={handleClearSelectedFiles}
            onRemoveSelectedFile={handleRemoveSelectedFile}
            variant={useGeospatialCompactForm ? 'geospatial' : 'full'}
            editMode={editMode}
            onCancel={onCancel}
            showCreateHeading={showCreateHeading}
          />

          <Col xs={12}>
            <SpatialSubmissionAlerts
              kind="validation"
              issues={issues}
              hasValidationErrors={hasValidationErrors}
            />
          </Col>

          <Col xs={12}>
            <SpatialSubmissionPreview
              editableFeatureCollection={editableFeatureCollection}
              requiresSectionIds={requiresSectionIds}
              featureSectionIds={featureSectionIds}
              existingSectionIds={existingSectionIds ?? []}
              selectedFeatureIndex={selectedFeatureIndex}
              setSelectedFeatureIndex={setSelectedFeatureIndex}
              selectedSectionFeature={selectedSectionFeature}
              onSectionIdChange={handleSectionIdChange}
              canCreateRequest={canCreateRequest}
              isCreatingRequest={isRequestSubmitting}
              requestCreated={requestCreated}
              onCreateRequest={handleCreateRequest}
              onSectionActionChange={handleSectionActionChange}
              onMultipleSectionActionChange={handleMultipleSectionActionChange}
            />
          </Col>
        </Row>
      </div>
    </div>
  );
};

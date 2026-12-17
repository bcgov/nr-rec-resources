import { useCallback, useMemo, useState } from 'react';
import { Alert, Button, Spinner, Stack } from 'react-bootstrap';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { EditableGuard } from '@/components/auth';
import { RecResourceLocationSection } from '@/pages/rec-resource-page/components/RecResourceLocationSection';
import { Route } from '@/routes/rec-resource/$id/geospatial';
import { useRecResource } from '@/pages/rec-resource-page/hooks/useRecResource';
import { useGetRecreationResourceGeospatial } from '@/services/hooks/recreation-resource-admin/useGetRecreationResourceGeospatial';
import { useGetMapFeatureRequestsByRecResourceId } from '@/services/hooks/recreation-resource-admin/useGetMapFeatureRequestsByRecResourceId';
import { useGetExhibitADocs } from '@/services/hooks/recreation-resource-admin/useGetExhibitADocs';
import { IMAP_URL } from '@/constants/urls';
import { buildImapUrlFromLatLng, buildImapUrlFromUtm } from '@/utils/imap';
import { SpatialSubmissionSection } from '@/components/RecResourceSpatial/SpatialSubmissionSection';
import { DocumentUploadModal } from '@/components/file/DocumentUploadModal';

import './RecResourceGeospatialSection.scss';
import { useRegenerateExhibitA } from '@/pages/rec-resource-page/components/RecResourceGeospatialSection/EditSection/hooks/useRegenerateExhibitA';
import { useAdjudicationReport } from '@/pages/rec-resource-page/components/RecResourceGeospatialSection/EditSection/hooks/useAdjudicationReport';
import { useUnarchiveFlow } from '@/pages/rec-resource-page/components/RecResourceGeospatialSection/EditSection/hooks/useUnarchiveFlow';
import { useSubmissionExhibitAUpload } from '@/pages/rec-resource-page/components/RecResourceGeospatialSection/EditSection/hooks/useSubmissionExhibitAUpload';
import { GeospatialFieldsCard } from '@/pages/rec-resource-page/components/RecResourceGeospatialSection/components/GeospatialFieldsCard';
import { SpatialSubmissionsTable } from '@/pages/rec-resource-page/components/RecResourceGeospatialSection/components/SpatialSubmissionsTable';
import { UnarchiveOptionsPanel } from '@/pages/rec-resource-page/components/RecResourceGeospatialSection/components/UnarchiveOptionsPanel';
import { RegenerateExhibitAModal } from '@/pages/rec-resource-page/components/RecResourceGeospatialSection/components/RegenerateExhibitAModal';
import { useAuthorizations } from '@/hooks/useAuthorizations';
import { RecResourceArchiveModal } from '@/pages/rec-resource-page/components/RecResourceOverviewSection/RecResourceArchiveModal';

export function RecResourceGeospatialSection() {
  const params = Route.useParams();
  const recResourceId = params?.id;
  const { recResource } = useRecResource();
  const { isSuperAdmin } = useAuthorizations();
  const isArchived = recResource?.rec_status_code === 'AR';

  const [isSpatialSubmissionOpen, setIsSpatialSubmissionOpen] = useState(false);
  const [isArchiveModalOpen, setIsArchiveModalOpen] = useState(false);
  // Keyed by application_guid only.
  const [exhibitAUrlBySubmission, setExhibitAUrlBySubmission] = useState<
    Record<string, string>
  >({});

  const { data: geospatialData } =
    useGetRecreationResourceGeospatial(recResourceId);
  const {
    data: mapFeatureRequests,
    isLoading: isRequestsLoading,
    isFetching: isRequestsFetching,
    refetch: refetchSpatialSubmissions,
  } = useGetMapFeatureRequestsByRecResourceId(recResourceId);
  const { data: exhibitADocs = [] } = useGetExhibitADocs(recResourceId);

  const handleExhibitAUrl = useCallback(
    (applicationGuid: string, url: string) => {
      setExhibitAUrlBySubmission((prev) => ({
        ...prev,
        [applicationGuid]: url,
      }));
    },
    [],
  );

  const unarchive = useUnarchiveFlow({
    recResourceId,
    recResource,
    isArchived,
    spatialFeatureGeometry:
      geospatialData?.spatial_feature_geometry ??
      recResource?.spatial_feature_geometry,
    sectionIds: geospatialData?.section_ids,
  });
  const upload = useSubmissionExhibitAUpload({
    recResourceId,
    onUploaded: handleExhibitAUrl,
  });
  const {
    fileInputRef,
    modalState,
    setModalFileName,
    hideModal,
    isUploading,
    startUpload,
    handleFileInputChange,
    confirmUpload,
  } = upload;
  const regenerate = useRegenerateExhibitA({ onGenerated: handleExhibitAUrl });
  const { viewAdjudicationReport } = useAdjudicationReport();

  const recResourceWithGeometry = useMemo(
    () =>
      recResource
        ? {
            ...recResource,
            site_point_geometry:
              geospatialData?.site_point_geometry ??
              recResource.site_point_geometry,
            spatial_feature_geometry:
              geospatialData?.spatial_feature_geometry ??
              recResource.spatial_feature_geometry,
          }
        : undefined,
    [
      geospatialData?.site_point_geometry,
      geospatialData?.spatial_feature_geometry,
      recResource,
    ],
  );

  const { latitude, longitude, utm_zone, utm_easting, utm_northing } =
    geospatialData || {};
  const imapUrl =
    latitude != null && longitude != null
      ? buildImapUrlFromLatLng(latitude, longitude)
      : utm_zone != null && utm_easting != null && utm_northing != null
        ? buildImapUrlFromUtm(utm_easting, utm_northing, utm_zone)
        : IMAP_URL;

  const submissionRows = useMemo(
    () =>
      [...(mapFeatureRequests?.data ?? [])].sort((a, b) => {
        const aTime = a.requested_at ? Date.parse(a.requested_at) : 0;
        const bTime = b.requested_at ? Date.parse(b.requested_at) : 0;
        return bTime - aTime;
      }),
    [mapFeatureRequests?.data],
  );
  const hasPendingSubmission = useMemo(
    () =>
      submissionRows.some((row) => {
        const normalized = row.amend_status_code?.toUpperCase().trim() ?? '';
        return (
          normalized.startsWith('PND') ||
          normalized.includes('PEND') ||
          normalized === 'PE' ||
          normalized.startsWith('PE-')
        );
      }),
    [submissionRows],
  );
  const hasApprovedSubmission = useMemo(
    () =>
      submissionRows.some(
        (row) => (row.amend_status_code?.toUpperCase().trim() ?? '') === 'APP',
      ),
    [submissionRows],
  );
  const forceNewRequest = !hasApprovedSubmission;
  const isRequestsBusy = isRequestsLoading || isRequestsFetching;
  const hasActiveSncscRequest = submissionRows.some((row) => {
    const status = row.amend_status_code?.toUpperCase().trim() ?? '';
    return Boolean(status) && !['APP', 'REJ', 'FAI'].includes(status);
  });
  const archiveBlockedReason = hasActiveSncscRequest
    ? 'Resource cannot be archived while there is an active SNCSC request.'
    : null;
  const disableCreateAction =
    isRequestsBusy || (!isArchived && hasPendingSubmission);

  const handleStartUnarchive = () => {
    setIsSpatialSubmissionOpen(false);
    unarchive.openOptions();
  };

  const createButtonLabel = isArchived ? 'Unarchive' : 'Amend';
  const handleCreateOrUnarchive = isArchived
    ? handleStartUnarchive
    : () => {
        if (hasPendingSubmission) {
          return;
        }
        setIsSpatialSubmissionOpen(true);
      };

  return (
    <Stack className="geospatial-section" direction="vertical" gap={4}>
      <GeospatialFieldsCard
        recResourceId={recResourceId}
        resourceTypeCode={recResource?.rec_resource_type_code}
        isArchived={isArchived}
        geospatialData={geospatialData}
      />

      {recResourceWithGeometry && (
        <div className="geospatial-section__card">
          <div className="geospatial-section__card-header">
            <h2 className="geospatial-section__card-title">Location map</h2>
          </div>
          <div className="geospatial-section__card-body">
            <RecResourceLocationSection
              recResource={recResourceWithGeometry}
              showHeading={false}
              imapUrl={imapUrl}
            />
          </div>
        </div>
      )}

      <div className="geospatial-section__card" id="spatial-submissions">
        <div className="geospatial-section__card-header">
          <h2 className="geospatial-section__card-title">
            Spatial submissions
          </h2>
        </div>
        <div className="geospatial-section__card-body">
          {isRequestsBusy ? (
            <Alert
              variant="light"
              className="mb-0 d-flex align-items-center gap-2"
            >
              <Spinner animation="border" size="sm" aria-hidden="true" />
              <span>Loading spatial submissions...</span>
            </Alert>
          ) : submissionRows.length === 0 ? (
            <p className="text-muted mb-0">No spatial submissions yet.</p>
          ) : (
            <SpatialSubmissionsTable
              rows={submissionRows}
              exhibitADocs={exhibitADocs}
              exhibitAUrlOverrides={exhibitAUrlBySubmission}
              isUploading={isUploading}
              isRegenerating={regenerate.isPending}
              onViewAdjudicationReport={viewAdjudicationReport}
              onUpload={startUpload}
              onRegenerate={regenerate.start}
            />
          )}

          <EditableGuard isArchived={isArchived}>
            {isSuperAdmin &&
            !isSpatialSubmissionOpen &&
            !unarchive.showOptions ? (
              <div className="geospatial-section__submission-controls mt-3">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={handleCreateOrUnarchive}
                  disabled={disableCreateAction}
                  aria-describedby={
                    !isArchived && hasPendingSubmission
                      ? 'submission-blocked-reason'
                      : undefined
                  }
                >
                  {createButtonLabel}
                </Button>
                {!isArchived && recResource && (
                  <Button
                    size="sm"
                    variant="outline-primary"
                    className="ms-2"
                    onClick={() => setIsArchiveModalOpen(true)}
                    disabled={isRequestsBusy || hasActiveSncscRequest}
                    aria-describedby={
                      archiveBlockedReason
                        ? 'archive-blocked-reason'
                        : undefined
                    }
                  >
                    Archive
                  </Button>
                )}
                {!isArchived &&
                (hasPendingSubmission ||
                  (recResource && archiveBlockedReason)) ? (
                  <Alert
                    variant="info"
                    className="geospatial-section__actions-notice d-flex gap-2 align-items-start mt-3 mb-0"
                  >
                    <FontAwesomeIcon
                      icon={faCircleInfo}
                      className="mt-1"
                      aria-hidden
                    />
                    <div>
                      <h3 className="h6 mb-1">Actions currently unavailable</h3>
                      <ul className="mb-0 ps-3">
                        {hasPendingSubmission && (
                          <li>
                            <strong>Amend:</strong>{' '}
                            <span id="submission-blocked-reason">
                              A pending spatial submission already exists. Wait
                              until it is processed before amending.
                            </span>
                          </li>
                        )}
                        {recResource && archiveBlockedReason && (
                          <li>
                            <strong>Archive:</strong>{' '}
                            <span id="archive-blocked-reason">
                              {archiveBlockedReason}
                            </span>
                          </li>
                        )}
                      </ul>
                    </div>
                  </Alert>
                ) : null}
              </div>
            ) : null}
          </EditableGuard>

          {unarchive.showOptions ? (
            <UnarchiveOptionsPanel
              features={unarchive.previewFeatures}
              resourceTypeCode={recResource?.rec_resource_type_code}
              archivedAt={unarchive.archivedAt}
              archiveAgeHours={unarchive.archiveAgeHours}
              totalAreaHectares={geospatialData?.total_area_hectares}
              totalLengthKm={geospatialData?.total_length_km}
              isBusy={unarchive.isRestoring}
              onReuse={() => {
                void unarchive.restoreWithExistingData();
              }}
              onUploadNew={() => {
                unarchive.closeOptions();
                setIsSpatialSubmissionOpen(true);
              }}
              onCancel={unarchive.closeOptions}
            />
          ) : null}

          {isSpatialSubmissionOpen ? (
            <div className="mt-4 pt-3 border-top">
              <SpatialSubmissionSection
                recResourceId={recResourceId}
                defaultRecreationTypeCode={recResource?.rec_resource_type_code}
                defaultNaturalResourceDistrict={
                  recResource?.natural_resource_org_unit_name || undefined
                }
                defaultRecreationDistrict={
                  recResource?.recreation_district?.district_code
                }
                editMode={true}
                forceNewRequest={forceNewRequest}
                useGeospatialCompactForm={true}
                existingSectionIds={geospatialData?.section_ids ?? undefined}
                showCreateHeading={true}
                onCancel={() => setIsSpatialSubmissionOpen(false)}
                onSubmissionResult={(status) => {
                  if (status.variant === 'success') {
                    setIsSpatialSubmissionOpen(false);
                    void refetchSpatialSubmissions();
                  }
                }}
              />
            </div>
          ) : null}

          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf"
            className="d-none"
            onChange={handleFileInputChange}
            aria-label="Upload Exhibit A document"
          />

          <DocumentUploadModal
            show={modalState.show}
            file={modalState.file}
            fileName={modalState.fileName}
            showAlert={false}
            fileNameError={modalState.fileNameError}
            onFileNameChange={setModalFileName}
            onCancel={hideModal}
            onConfirm={confirmUpload}
            title="Upload Exhibit A document"
          />

          <RegenerateExhibitAModal
            state={regenerate.state}
            isPending={regenerate.isPending}
            onChange={regenerate.updateOptions}
            onCancel={regenerate.cancel}
            onConfirm={() => {
              void regenerate.confirm();
            }}
          />
          {recResource && (
            <RecResourceArchiveModal
              show={isArchiveModalOpen}
              recResourceId={recResourceId}
              resourceName={recResource.name}
              archiveBlockedReason={archiveBlockedReason}
              onCancel={() => setIsArchiveModalOpen(false)}
            />
          )}
        </div>
      </div>
    </Stack>
  );
}

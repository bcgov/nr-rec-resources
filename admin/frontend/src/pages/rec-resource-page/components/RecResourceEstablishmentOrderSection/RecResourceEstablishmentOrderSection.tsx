import { GalleryAccordion } from '@/components/file/GalleryAccordion';
import { GalleryFileCard } from '@/pages/rec-resource-page/components/RecResourceFileSection/GalleryFileCard';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFilePdf } from '@fortawesome/free-solid-svg-icons';
import { COLOR_RED } from '@/styles/colors';
import { ESTABLISHMENT_ORDER_ACTIONS } from './constants';
import { useEstablishmentOrderState } from '@/pages/rec-resource-page/hooks/useEstablishmentOrderState';
import { useAuthorizations } from '@/hooks/useAuthorizations';
import { DeleteFileModal } from '@/components/delete-confirmation-modal/DeleteFileModal';
import { DocumentUploadModal } from '@/components/file/DocumentUploadModal';

interface RecResourceEstablishmentOrderSectionProps {
  recResourceId: string;
  isArchived?: boolean;
}

const MAX_UPLOADS = 30;

export const RecResourceEstablishmentOrderSection = ({
  recResourceId,
  isArchived = false,
}: RecResourceEstablishmentOrderSectionProps) => {
  const { canEdit, isSuperAdmin } = useAuthorizations();
  const canModifyFiles = canEdit && (!isArchived || isSuperAdmin);
  const {
    galleryFiles,
    isLoading,
    isUploadDisabled,
    uploadModalState,
    deleteModalState,
    handleUploadClick,
    handleFileDrop,
    handleUploadConfirm,
    handleUploadCancel,
    handleDeleteConfirm,
    handleDeleteCancel,
    handleFileAction,
    setUploadFileName,
  } = useEstablishmentOrderState(recResourceId);

  const reachedMaxUploads = (galleryFiles?.length ?? 0) >= MAX_UPLOADS;
  const uploadDisabled =
    !canModifyFiles || isUploadDisabled || reachedMaxUploads;

  return (
    <section>
      <h2 className="my-3">Establishment orders</h2>

      {/* warning when the max upload limit is reached */}
      {reachedMaxUploads && (
        <div className="alert alert-warning" role="alert">
          Upload limit reached. Maximum {MAX_UPLOADS} documents allowed.
        </div>
      )}

      <GalleryAccordion
        eventKey="establishment-orders"
        title="Documents"
        description="Documents are only accepted in PDF format with a 9.5 MB file size limit. Maximum 30 documents."
        items={galleryFiles}
        uploadLabel="Upload"
        onFileUploadTileClick={canModifyFiles ? handleUploadClick : undefined}
        onFileDrop={canModifyFiles ? handleFileDrop : undefined}
        uploadDisabled={uploadDisabled}
        showInfoBanner={canModifyFiles}
        renderItem={(file) => (
          <GalleryFileCard
            file={file}
            getFileActionHandler={handleFileAction}
            actions={canModifyFiles ? ESTABLISHMENT_ORDER_ACTIONS : []}
            topContent={
              <FontAwesomeIcon icon={faFilePdf} size="2x" color={COLOR_RED} />
            }
          />
        )}
        isLoading={isLoading}
      />

      <DocumentUploadModal
        show={uploadModalState.show}
        file={uploadModalState.file}
        fileName={uploadModalState.fileName}
        fileNameError={uploadModalState.fileNameError}
        onFileNameChange={setUploadFileName}
        onCancel={handleUploadCancel}
        onConfirm={handleUploadConfirm}
        title="Upload establishment order"
        showAlert={false}
      />

      <DeleteFileModal
        show={deleteModalState.show}
        file={deleteModalState.file}
        onCancel={handleDeleteCancel}
        onConfirm={handleDeleteConfirm}
        title="Delete establishment order"
        alertText="Deleting this establishment order document is permanent and cannot be undone."
        confirmationText="Are you sure you want to delete this establishment order?"
      />
    </section>
  );
};

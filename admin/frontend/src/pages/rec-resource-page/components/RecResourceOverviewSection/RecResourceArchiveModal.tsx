import { Col, Modal, Row } from 'react-bootstrap';
import { CustomButton } from '@/components';
import { capitalizeWords } from '@shared/utils/capitalizeWords';
import { useArchiveRecResource } from '@/services/hooks/recreation-resource-admin/useArchiveRecResource';
import { ResponseError } from '@/services/recreation-resource-admin';
import './RecResourceArchiveModal.scss';
import { useState } from 'react';

interface RecResourceArchiveModalProps {
  show: boolean;
  recResourceId: string;
  resourceName: string;
  archiveBlockedReason?: string | null;
  onCancel: () => void;
}

export function RecResourceArchiveModal({
  show,
  recResourceId,
  resourceName,
  archiveBlockedReason,
  onCancel,
}: RecResourceArchiveModalProps) {
  const [isErrorState, setIsErrorState] = useState(false);
  const [errorMessage, setErrorMessage] = useState(
    "Resource couldn't be archived",
  );
  const { mutateAsync: archiveResource } = useArchiveRecResource();

  const isArchiveBlocked = Boolean(archiveBlockedReason?.trim());

  const getErrorMessage = async (error: unknown) => {
    if (error instanceof ResponseError) {
      try {
        const payload = (await error.response.clone().json()) as {
          message?: string | string[];
        };
        if (typeof payload.message === 'string') {
          return payload.message;
        }
        if (Array.isArray(payload.message) && payload.message[0]) {
          return payload.message[0];
        }
      } catch {
        return "Resource couldn't be archived";
      }
    }

    if (error instanceof Error && error.message.trim()) {
      return error.message;
    }

    return "Resource couldn't be archived";
  };

  const handleArchive = async () => {
    if (isArchiveBlocked) {
      setIsErrorState(true);
      setErrorMessage(archiveBlockedReason ?? "Resource couldn't be archived");
      return;
    }

    try {
      await archiveResource({ recResourceId: recResourceId });
      onCancel();
    } catch (error) {
      const message = await getErrorMessage(error);
      setErrorMessage(message);
      setIsErrorState(true);
    }
  };

  const handleCancel = () => {
    setIsErrorState(false);
    setErrorMessage("Resource couldn't be archived");
    onCancel();
  };

  return (
    <Modal
      show={show}
      onHide={handleCancel}
      centered
      className="archive-resource-modal"
      size="lg"
    >
      <Modal.Header closeButton className="archive-resource-modal__header">
        <Modal.Title className="archive-resource-modal__title">
          Archive Resource
        </Modal.Title>
      </Modal.Header>
      <Modal.Body className="archive-resource-modal__body">
        {!isErrorState && (
          <span className="archive-resource-modal__subtitle">{`${capitalizeWords(resourceName)} (${recResourceId}) will be archived.`}</span>
        )}
        <Row className="gy-3 mt-1">
          <Col>
            {isErrorState ? (
              <>
                <p>{errorMessage}</p>
                <p>No changes were made.</p>
              </>
            ) : (
              <>
                {isArchiveBlocked ? <p>{archiveBlockedReason}</p> : null}
                Once archived, the resource will:
                <ul>
                  <li>
                    no longer appear as an active resource on the public website
                  </li>
                  <li>be excluded from default active-resource reporting</li>
                  <li>remain available in RecSpace for historical reference</li>
                </ul>
                <span className="fw-bold">
                  No resource information will be deleted.
                </span>
              </>
            )}
          </Col>
        </Row>
      </Modal.Body>
      <Modal.Footer>
        <CustomButton variant="outline-primary" onClick={handleCancel}>
          {isErrorState ? 'Dismiss' : 'Cancel'}
        </CustomButton>
        {!isArchiveBlocked ? (
          <CustomButton variant="primary" onClick={handleArchive}>
            {isErrorState ? 'Try again' : 'Archive resource'}
          </CustomButton>
        ) : null}
      </Modal.Footer>
    </Modal>
  );
}

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, Dropdown, Form, Modal, Spinner } from 'react-bootstrap';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faClockRotateLeft,
  faPen,
  faStar,
  faTrash,
} from '@fortawesome/free-solid-svg-icons';
import type { EditableAdminSearchFilters } from '@/pages/search/constants';
import type {
  AdminSearchColumnId,
  AdminSearchSort,
} from '@/pages/search/types';
import { useSavedSearchFilters } from '@/pages/search/hooks/useSavedSearchFilters';
import type {
  SavedAdminSearchFilter,
  SavedAdminSearchFilterInput,
} from '@/pages/search/savedSearchFiltersApi';
import { DeleteConfirmationModal } from '@/components/delete-confirmation-modal/DeleteConfirmationModal';

interface SavedSearchFiltersMenuProps {
  filters: EditableAdminSearchFilters;
  columns: AdminSearchColumnId[];
  sort: AdminSearchSort;
  onApply: (saved: SavedAdminSearchFilter) => void;
}

const displayAge = (usedAt: string | null) => {
  if (!usedAt) return 'Not used yet';
  const days = Math.floor(
    (Date.now() - new Date(usedAt).getTime()) / 86_400_000,
  );
  if (days < 1) return 'Used today';
  if (days === 1) return 'Used yesterday';
  return `Used ${days} days ago`;
};

const ADMIN_SEARCH_PARAM_NAMES = [
  'q',
  'sort',
  'page',
  'page_size',
  'type',
  'district',
  'activities',
  'access',
  'closestCommunity',
  'visibleOnWebsite',
  'websiteVisibility',
  'establishment_date_from',
  'establishment_date_to',
  'established',
  'publicAccessStatus',
  'recStatus',
];

const hasExplicitSearchParams = () => {
  const params = new URLSearchParams(window.location.search);
  return ADMIN_SEARCH_PARAM_NAMES.some((name) => params.has(name));
};

export function SavedSearchFiltersMenu({
  filters,
  columns,
  sort,
  onApply,
}: Readonly<SavedSearchFiltersMenuProps>) {
  const savedSearches = useSavedSearchFilters();
  const {
    filters: savedFilters,
    isAuthenticated,
    isReady,
    markUsed,
    userIdir,
  } = savedSearches;
  const defaultAppliedForUser = useRef<string | null>(null);
  const [editing, setEditing] = useState<SavedAdminSearchFilter | null>(null);
  const [pendingDelete, setPendingDelete] =
    useState<SavedAdminSearchFilter | null>(null);
  const [name, setName] = useState('');
  const [showDialog, setShowDialog] = useState(false);
  const currentInput: Omit<SavedAdminSearchFilterInput, 'name' | 'is_default'> =
    {
      filters,
      columns,
      sort,
    };

  useEffect(() => {
    if (
      !userIdir ||
      !isAuthenticated ||
      !isReady ||
      defaultAppliedForUser.current === userIdir
    ) {
      return;
    }

    defaultAppliedForUser.current = userIdir;
    if (hasExplicitSearchParams()) return;

    const defaultFilter = savedFilters.find((saved) => saved.is_default);
    if (defaultFilter) {
      void markUsed(defaultFilter.id);
      onApply(defaultFilter);
    }
  }, [markUsed, onApply, savedFilters, isAuthenticated, isReady, userIdir]);

  const openNew = () => {
    setName(editing ? `${editing.name} copy` : '');
    setEditing(null);
    setShowDialog(true);
  };

  const openEdit = (saved: SavedAdminSearchFilter) => {
    setEditing(saved);
    setName(saved.name);
    onApply(saved);
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const payload = {
      ...currentInput,
      name: name.trim(),
      is_default: false,
    };
    await savedSearches.create(payload);
    setShowDialog(false);
    setEditing(null);
  };

  const saveEditing = async () => {
    if (!editing) return;
    await savedSearches.update({ id: editing.id, filter: currentInput });
    setEditing(null);
  };

  const apply = (saved: SavedAdminSearchFilter) => {
    setEditing(null);
    void savedSearches.markUsed(saved.id);
    onApply(saved);
  };

  const cancelEditing = () => {
    if (editing) onApply(editing);
    setEditing(null);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    await savedSearches.remove(pendingDelete.id);
    setPendingDelete(null);
    if (editing?.id === pendingDelete.id) setEditing(null);
  };

  return (
    <>
      {editing && (
        <div
          className="saved-search-editing d-flex align-items-center gap-2"
          role="status"
        >
          <span>Editing saved filter: {editing.name}</span>
          <Button variant="primary" size="sm" onClick={openNew}>
            Save as New
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={savedSearches.isSaving}
            onClick={() => void saveEditing()}
          >
            {savedSearches.isSaving ? 'Updating…' : `Update ${editing.name}`}
          </Button>
          <Button variant="link" size="sm" onClick={cancelEditing}>
            Cancel
          </Button>
        </div>
      )}
      <Dropdown align="end">
        <Dropdown.Toggle
          variant="outline-primary"
          className="control-button saved-search-toggle d-flex align-items-center gap-2"
        >
          <FontAwesomeIcon icon={faClockRotateLeft} aria-hidden="true" />
          Saved filters{editing ? `: ${editing.name}` : ''}
        </Dropdown.Toggle>
        <Dropdown.Menu className="saved-search-menu">
          <div className="saved-search-menu__heading">SAVED</div>
          {savedSearches.isLoading && (
            <div className="saved-search-menu__message">
              <Spinner
                size="sm"
                animation="border"
                aria-label="Loading saved filters"
              />
            </div>
          )}
          {savedSearches.error && (
            <div className="saved-search-menu__message text-danger">
              Could not load saved filters.
            </div>
          )}
          {!savedSearches.isLoading &&
            !savedSearches.error &&
            savedSearches.filters.length === 0 && (
              <div className="saved-search-menu__message">
                No saved filters yet.
              </div>
            )}
          {savedSearches.filters.map((saved) => (
            <div className="saved-search-menu__item" key={saved.id}>
              <div className="saved-search-menu__details">
                <Button
                  variant="link"
                  className="saved-search-menu__apply"
                  onClick={() => apply(saved)}
                >
                  {saved.name}
                </Button>
                {saved.is_default && (
                  <span className="saved-search-menu__badge">Default</span>
                )}
                <div className="saved-search-menu__summary">
                  {[
                    ...Object.entries(saved.filters).flatMap(([key, value]) =>
                      Array.isArray(value)
                        ? value.map(String)
                        : value
                          ? [`${key.replaceAll('_', ' ')}: ${String(value)}`]
                          : [],
                    ),
                    `Sort: ${saved.sort.replace(':', ' ')}`,
                  ].map((entry) => (
                    <span className="saved-search-menu__chip" key={entry}>
                      {entry}
                    </span>
                  ))}
                </div>
                <div className="saved-search-menu__age">
                  {displayAge(saved.last_used_at)}
                </div>
              </div>
              <div className="saved-search-menu__actions">
                <Button
                  variant="link"
                  aria-label={
                    saved.is_default
                      ? `Unset ${saved.name} as default`
                      : `Set ${saved.name} as default`
                  }
                  title={saved.is_default ? 'Unset default' : 'Set as default'}
                  onClick={() =>
                    void savedSearches.update({
                      id: saved.id,
                      filter: { is_default: !saved.is_default },
                    })
                  }
                >
                  <FontAwesomeIcon
                    icon={faStar}
                    className={saved.is_default ? 'is-default' : ''}
                  />
                </Button>
                <Button
                  variant="link"
                  aria-label={`Edit ${saved.name}`}
                  title="Edit saved search filters"
                  onClick={() => openEdit(saved)}
                >
                  <FontAwesomeIcon icon={faPen} />
                </Button>
                <Button
                  variant="link"
                  aria-label={`Delete ${saved.name}`}
                  title="Delete saved filter"
                  onClick={() => setPendingDelete(saved)}
                >
                  <FontAwesomeIcon icon={faTrash} />
                </Button>
              </div>
            </div>
          ))}
          {!editing && (
            <div className="saved-search-menu__footer">
              <Button variant="primary" onClick={openNew}>
                Save current search
              </Button>
            </div>
          )}
        </Dropdown.Menu>
      </Dropdown>

      <Modal show={showDialog} onHide={() => setShowDialog(false)} centered>
        <Form onSubmit={(event) => void save(event)}>
          <Modal.Header closeButton>
            <Modal.Title>Save current search as a new filter</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form.Group controlId="saved-search-filter-name">
              <Form.Label>Filter name</Form.Label>
              <Form.Control
                autoFocus
                required
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button
              variant="outline-secondary"
              onClick={() => setShowDialog(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={savedSearches.isSaving || !name.trim()}
            >
              {savedSearches.isSaving ? 'Saving…' : 'Save filter'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      <DeleteConfirmationModal
        show={pendingDelete !== null}
        title="Delete saved filter?"
        description={`Are you sure you want to delete “${pendingDelete?.name ?? ''}”? This action cannot be undone.`}
        isDeleting={savedSearches.isDeleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
        confirmText="Delete filter"
        confirmVariant="outline-primary"
        confirmButtonClassName="delete-confirmation-modal__confirm-button--blue-outline"
        deletingText="Deleting…"
      />
    </>
  );
}

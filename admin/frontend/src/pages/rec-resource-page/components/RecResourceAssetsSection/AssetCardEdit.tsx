import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Card, Form, InputGroup, Button } from 'react-bootstrap';
import { useAuthorizations } from '@/hooks/useAuthorizations';
import { DeleteConfirmationModal } from '@/components/delete-confirmation-modal/DeleteConfirmationModal';
import { AssetCardRepairsEdit } from './AssetCardRepairsEdit';
import { CAMPSITE_STRUCTURE_CODE, CampsiteGroup } from './campsiteGrouping';
import { isTrailAssetCode } from './trailStations';
import type { Asset, AssetCode, RepairCode } from './types';
import type { UpdateRecreationAssetRepairDto } from '@/services/recreation-resource-admin';
import type { RepairFormState } from './repairShared';
import './AssetCard.scss';
import './AssetCardEdit.scss';
import {
  latitudeRegisterOptions,
  longitudeRegisterOptions,
} from './coordinateRegisterOptions';
import { HelpIcon } from '@/components/help-icon';
import { ACTUAL_VALUE_HELP_TEXT, DEFAULT_VALUE_HELP_TEXT } from './helperTexts';
import { getEndNumberOrString } from './assetEditShared';

export interface AssetEditFormValues {
  asset_comment: string;
  asset_length: string;
  asset_width: string;
  asset_area: string;
  longitude: string;
  latitude: string;
  actual_value: string;
  parent_id: string;
}

export type AssetDeleteMode = 'unassign-children' | 'delete-with-campsite';

interface AssetCardEditProps {
  asset: Asset;
  repairCodes: RepairCode[];
  assetCodes?: AssetCode[];
  className?: string;
  recResourceId: string;
  campsites?: CampsiteGroup[];
  onChange: (assetId: number, values: AssetEditFormValues) => void;
  onRepairChange?: (
    repairId: number,
    dto: Partial<UpdateRecreationAssetRepairDto>,
  ) => void;
  onNewRepairChange?: (assetId: number, form: RepairFormState | null) => void;
  onDelete?: (assetId: number, mode?: AssetDeleteMode) => void;
  linkedAssetCount?: number;
  saveAttemptCount?: number;
}

export function AssetCardEdit({
  asset,
  repairCodes,
  assetCodes = [],
  className = '',
  recResourceId,
  campsites,
  onChange,
  onRepairChange,
  onNewRepairChange,
  onDelete,
  linkedAssetCount = 0,
  saveAttemptCount = 0,
}: AssetCardEditProps) {
  const { canDelete, canEdit, isSuperAdmin } = useAuthorizations();
  const isCampsite = asset.asset_code === CAMPSITE_STRUCTURE_CODE;
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteMode, setDeleteMode] =
    useState<AssetDeleteMode>('unassign-children');

  const selectedAssetCode = assetCodes.find(
    (c) => c.asset_code === asset.asset_code,
  );
  const lengthEnabled = selectedAssetCode?.has_length ?? false;
  const widthEnabled = selectedAssetCode?.has_width ?? false;
  const areaEnabled = selectedAssetCode?.has_area ?? false;
  const repairs = asset.recreation_asset_repair ?? [];
  const assetName = asset.asset_name?.trim() || 'this asset';
  const unassignLinkedAssetsLabel = isCampsite
    ? 'Delete campsite and unassign linked assets'
    : 'Delete asset and unassign linked assets';
  const deleteLinkedAssetsLabel = isCampsite
    ? 'Delete campsite and all linked assets'
    : 'Delete asset and all linked assets';
  const isTrailAsset = isTrailAssetCode(asset.asset_code, assetCodes);
  const hasLinkedAssets = isCampsite && linkedAssetCount > 0;

  const {
    register,
    getValues,
    trigger,
    formState: { errors },
  } = useForm<AssetEditFormValues>({
    mode: 'onSubmit',
    reValidateMode: 'onSubmit',
    defaultValues: {
      asset_comment: asset.asset_comment ?? '',
      asset_length:
        asset.asset_length != null ? String(asset.asset_length) : '',
      asset_width: asset.asset_width != null ? String(asset.asset_width) : '',
      asset_area: asset.asset_area != null ? String(asset.asset_area) : '',
      longitude: asset.longitude != null ? String(asset.longitude) : '',
      latitude: asset.latitude != null ? String(asset.latitude) : '',
      actual_value:
        asset.actual_value != null ? String(asset.actual_value) : '',
      parent_id: asset.parent_id != null ? String(asset.parent_id) : '',
    },
  });

  useEffect(() => {
    if (saveAttemptCount > 0) {
      void trigger(['latitude', 'longitude']);
    }
  }, [saveAttemptCount, trigger]);

  function handleChange(
    field: keyof AssetEditFormValues,
    value: AssetEditFormValues[keyof AssetEditFormValues],
  ) {
    onChange(asset.asset_id, {
      ...getValues(),
      [field]: value,
    });
  }

  const assetCommentField = register('asset_comment');
  const assetLengthField = register('asset_length');
  const assetWidthField = register('asset_width');
  const assetAreaField = register('asset_area');
  const longitudeField = register(
    'longitude',
    longitudeRegisterOptions(getValues),
  );
  const latitudeField = register(
    'latitude',
    latitudeRegisterOptions(getValues),
  );
  const actualValueField = register('actual_value');
  const campsiteField = register('parent_id');

  const id = asset.asset_id;

  return (
    <>
      <Card className={`asset-card ${className}`}>
        <Card.Body>
          <div className="asset-card__header asset-card-edit__body">
            <div className="asset-card-edit__header-row">
              <h3 className="asset-card-edit__title">{asset.asset_name}</h3>
              {onDelete && (canDelete || canEdit || isSuperAdmin) && (
                <Button
                  type="button"
                  variant="outline-primary"
                  size="sm"
                  className="asset-card-edit__delete-btn"
                  onClick={() => setShowDeleteConfirm(true)}
                >
                  Delete
                </Button>
              )}
            </div>

            <Form.Group
              controlId={`asset-comment-${id}`}
              className="asset-card-edit__name-group"
            >
              <Form.Label>Asset description</Form.Label>
              <Form.Control
                type="text"
                {...assetCommentField}
                onChange={(e) => {
                  void assetCommentField.onChange(e);
                  handleChange('asset_comment', e.target.value);
                }}
              />
            </Form.Group>

            <div className="asset-card-edit__fields">
              {!isCampsite && (
                <Form.Group controlId={`asset-length-${id}`}>
                  <Form.Label>Length</Form.Label>
                  <InputGroup>
                    <Form.Control
                      type="number"
                      {...assetLengthField}
                      disabled={!lengthEnabled}
                      onChange={(e) => {
                        void assetLengthField.onChange(e);
                        handleChange('asset_length', e.target.value);
                      }}
                    />
                    <InputGroup.Text>m</InputGroup.Text>
                  </InputGroup>
                </Form.Group>
              )}

              {!isCampsite && (
                <Form.Group controlId={`asset-width-${id}`}>
                  <Form.Label>Width</Form.Label>
                  <InputGroup>
                    <Form.Control
                      type="number"
                      {...assetWidthField}
                      disabled={!widthEnabled}
                      onChange={(e) => {
                        void assetWidthField.onChange(e);
                        handleChange('asset_width', e.target.value);
                      }}
                    />
                    <InputGroup.Text>m</InputGroup.Text>
                  </InputGroup>
                </Form.Group>
              )}

              {!isCampsite && (
                <Form.Group controlId={`asset-area-${id}`}>
                  <Form.Label>Area</Form.Label>
                  <InputGroup>
                    <Form.Control
                      type="number"
                      {...assetAreaField}
                      disabled={!areaEnabled}
                      onChange={(e) => {
                        void assetAreaField.onChange(e);
                        handleChange('asset_area', e.target.value);
                      }}
                    />
                    <InputGroup.Text>
                      m<sup>2</sup>
                    </InputGroup.Text>
                  </InputGroup>
                </Form.Group>
              )}

              <Form.Group controlId={`asset-latitude-${id}`}>
                <Form.Label>Latitude</Form.Label>
                <Form.Control
                  type="number"
                  step="any"
                  isInvalid={!!errors.latitude}
                  {...latitudeField}
                  onChange={(e) => {
                    void latitudeField.onChange(e);
                    handleChange('latitude', e.target.value);
                  }}
                />
                <Form.Control.Feedback type="invalid">
                  {errors.latitude?.message}
                </Form.Control.Feedback>
              </Form.Group>

              <Form.Group controlId={`asset-longitude-${id}`}>
                <Form.Label>Longitude</Form.Label>
                <Form.Control
                  type="number"
                  step="any"
                  isInvalid={!!errors.longitude}
                  {...longitudeField}
                  onChange={(e) => {
                    void longitudeField.onChange(e);
                    handleChange('longitude', e.target.value);
                  }}
                />
                <Form.Control.Feedback type="invalid">
                  {errors.longitude?.message}
                </Form.Control.Feedback>
              </Form.Group>

              {!isCampsite && (
                <Form.Group controlId={`asset-default-value-${id}`}>
                  <Form.Label>
                    Default value
                    <HelpIcon
                      id={`edit-default-value-help-${id}`}
                      text={DEFAULT_VALUE_HELP_TEXT}
                    />
                  </Form.Label>
                  <InputGroup>
                    <InputGroup.Text>$</InputGroup.Text>

                    <Form.Control
                      type="number"
                      step="any"
                      disabled
                      value={selectedAssetCode?.default_value ?? ''}
                    />
                  </InputGroup>
                </Form.Group>
              )}

              {!isCampsite && (
                <Form.Group controlId={`asset-actual-value-${id}`}>
                  <Form.Label>
                    Actual value
                    <HelpIcon
                      id={`edit-actual-value-help-${id}`}
                      text={ACTUAL_VALUE_HELP_TEXT}
                    />
                  </Form.Label>
                  <InputGroup>
                    <InputGroup.Text>$</InputGroup.Text>
                    <Form.Control
                      type="number"
                      step="any"
                      {...actualValueField}
                      onChange={(e) => {
                        void actualValueField.onChange(e);
                        handleChange('actual_value', e.target.value);
                      }}
                    />
                  </InputGroup>
                </Form.Group>
              )}
              {!isCampsite && (
                <Form.Group
                  controlId="field-campsite"
                  className="d-flex flex-column h-100"
                >
                  <Form.Label>Assign to campsite</Form.Label>
                  <Form.Select
                    className="mt-auto"
                    {...campsiteField}
                    onChange={(e) => {
                      void campsiteField.onChange(e);
                      handleChange('parent_id', e.target.value);
                    }}
                  >
                    <option value="">None</option>
                    {campsites &&
                      campsites.map((c) => {
                        return (
                          <option
                            value={c.campsite.asset_id}
                            key={c.campsite.asset_id}
                          >
                            {getEndNumberOrString(c.campsite.asset_name)}
                          </option>
                        );
                      })}
                  </Form.Select>
                </Form.Group>
              )}
            </div>

            <AssetCardRepairsEdit
              assetId={asset.asset_id}
              repairs={repairs}
              repairCodes={repairCodes}
              recResourceId={recResourceId}
              isTrailAsset={isTrailAsset}
              onRepairChange={onRepairChange}
              onNewRepairChange={onNewRepairChange}
              saveAttemptCount={saveAttemptCount}
            />
          </div>
        </Card.Body>
      </Card>

      {onDelete && (
        <DeleteConfirmationModal
          show={showDeleteConfirm}
          title={isCampsite ? 'Delete campsite?' : 'Delete asset?'}
          description={
            hasLinkedAssets ? (
              <>
                Deleting <strong>{assetName}</strong> will affect{' '}
                {linkedAssetCount} linked asset
                {linkedAssetCount === 1 ? '' : 's'}.
              </>
            ) : (
              <>
                Are you sure you want to delete <strong>{assetName}</strong>?
              </>
            )
          }
          onCancel={() => {
            setShowDeleteConfirm(false);
            setDeleteMode('unassign-children');
          }}
          onConfirm={() => {
            setShowDeleteConfirm(false);
            onDelete(asset.asset_id, hasLinkedAssets ? deleteMode : undefined);
            setDeleteMode('unassign-children');
          }}
          confirmText="Delete"
          confirmVariant="outline-primary"
          confirmButtonClassName="delete-confirmation-modal__confirm-button--blue-outline"
        >
          {hasLinkedAssets && (
            <div className="mt-3">
              <Form.Check
                type="radio"
                id={`delete-mode-unassign-${asset.asset_id}`}
                name={`delete-mode-${asset.asset_id}`}
                label={unassignLinkedAssetsLabel}
                checked={deleteMode === 'unassign-children'}
                onChange={() => setDeleteMode('unassign-children')}
              />
              <Form.Check
                className="mt-2"
                type="radio"
                id={`delete-mode-cascade-${asset.asset_id}`}
                name={`delete-mode-${asset.asset_id}`}
                label={deleteLinkedAssetsLabel}
                checked={deleteMode === 'delete-with-campsite'}
                onChange={() => setDeleteMode('delete-with-campsite')}
              />
            </div>
          )}
        </DeleteConfirmationModal>
      )}
    </>
  );
}

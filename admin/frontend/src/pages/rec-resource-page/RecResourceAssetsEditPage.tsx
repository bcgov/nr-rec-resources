import { useRecResourceNavigate } from '@/pages/rec-resource-page/hooks/useRecResourceNavigate';
import { useState } from 'react';
import { useParams, useSearch } from '@tanstack/react-router';
import {
  Dropdown,
  Spinner,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
} from 'react-bootstrap';
import { faPlus } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { CustomButton } from '@/components';
import {
  useCreateAssetRepair,
  useDeleteAsset,
  useGetAssetCodes,
  useGetAssetsByRecResourceId,
  useGetRecreationResourceById,
  useGetRepairCodes,
  useUpdateAsset,
  useUpdateAssetRepair,
  useUpdateRecreationResource,
} from '@/services/hooks/recreation-resource-admin';
import type { UpdateRecreationAssetRepairDto } from '@/services/recreation-resource-admin';
import { ROUTE_PATHS } from '@/constants/routes';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { addErrorNotification } from '@/store/notificationStore';
import { toDateInputValue } from '@/utils/assetForm';
import { InspectionDatesEdit } from './components/RecResourceAssetsSection/InspectionDatesEdit';
import { AssetCard } from './components/RecResourceAssetsSection/AssetCard';
import { AssetCardEdit } from './components/RecResourceAssetsSection/AssetCardEdit';
import { AssetSummaryCards } from './components/RecResourceAssetsSection/AssetSummaryCards';
import { AssetTypeCard } from './components/RecResourceAssetsSection/AssetTypeCard';
import { AssetTypeCardEdit } from './components/RecResourceAssetsSection/AssetTypeCardEdit';
import { computeAssetSummary } from './components/RecResourceAssetsSection/assetSummary';
import { groupAssetsByType } from './components/RecResourceAssetsSection/assetTypeGrouping';
import { groupAssetsByCampsite } from './components/RecResourceAssetsSection/campsiteGrouping';
import {
  buildAssetUpdateDto,
  buildInspectionDatesDto,
} from './components/RecResourceAssetsSection/editPayloads';
import {
  buildPendingAssetChanges,
  buildPendingAssetRepairChanges,
  deleteAssetWithLinkedChildren,
  getCoordinateValidationError,
} from './components/RecResourceAssetsSection/assetEditShared';
import {
  buildRepairMutationDto,
  hasRepairFormStationErrors,
  isRepairFormEmpty,
  type RepairFormState,
} from './components/RecResourceAssetsSection/repairShared';
import assetType from '@shared/assets/icons/asset-type-outline.svg';
import campingType from '@shared/assets/icons/camping-type.svg';
import type {
  AssetDeleteMode,
  AssetEditFormValues,
} from './components/RecResourceAssetsSection/AssetCardEdit';

export function RecResourceAssetsEditPage() {
  const { id: recResourceId } = useParams({ from: '/rec-resource/$id' });
  const search = useSearch({ from: '/rec-resource/$id/assets/edit' });
  const navigate = useRecResourceNavigate();

  // editGroup is the structureCode of the group currently in edit mode
  const editGroup: string | undefined = (search as Record<string, string>)
    .editGroup;

  const {
    data: assets,
    isLoading: isAssetsLoading,
    isError: isAssetsError,
  } = useGetAssetsByRecResourceId(recResourceId);
  const { data: assetCodes = [] } = useGetAssetCodes();
  const { data: repairCodes = [] } = useGetRepairCodes();
  const { data: resource } = useGetRecreationResourceById(recResourceId);
  const { mutateAsync: updateAsset } = useUpdateAsset();
  const { mutateAsync: updateRepair } = useUpdateAssetRepair();
  const { mutateAsync: createRepair } = useCreateAssetRepair();
  const { mutateAsync: updateResource } = useUpdateRecreationResource();
  const { mutateAsync: deleteAssetMutation } = useDeleteAsset();

  const [pendingChanges, setPendingChanges] = useState<
    Map<number, AssetEditFormValues>
  >(new Map());
  const [pendingRepairChanges, setPendingRepairChanges] = useState<
    Map<number, Partial<UpdateRecreationAssetRepairDto>>
  >(new Map());
  // Unsaved "Add repair" forms keyed by asset id, created on the main Save
  const [pendingNewRepairs, setPendingNewRepairs] = useState<
    Map<number, RepairFormState>
  >(new Map());
  const [isSaving, setIsSaving] = useState(false);
  const [saveAttemptCount, setSaveAttemptCount] = useState(0);
  const [hasImmediateChanges, setHasImmediateChanges] = useState(false);

  // Inspection edit state
  const [isEditingInspections, setIsEditingInspections] = useState(false);
  const [inspectionDate, setInspectionDate] = useState('');
  const [dangerTreeDate, setDangerTreeDate] = useState('');
  const [isSavingInspections, setIsSavingInspections] = useState(false);

  const summaryInspectionDate = inspectionDate
    ? new Date(inspectionDate)
    : (resource?.last_rec_inspection_date ?? null);
  const summaryDangerTreeDate = dangerTreeDate
    ? new Date(dangerTreeDate)
    : (resource?.last_hzrd_tree_assess_date ?? null);

  const summary = computeAssetSummary(
    assets ?? [],
    summaryInspectionDate,
    summaryDangerTreeDate,
  );
  const typeGroups = groupAssetsByType(assets ?? [], assetCodes ?? []);
  const campsiteGroups = groupAssetsByCampsite(assets ?? []);
  const hasCampsites = campsiteGroups.length > 0;

  const hasUnsavedChanges =
    pendingChanges.size > 0 ||
    pendingRepairChanges.size > 0 ||
    Array.from(pendingNewRepairs.values()).some(
      (form) => !isRepairFormEmpty(form),
    );
  const { allowNavigation, unsavedChangesModal } =
    useUnsavedChangesGuard(hasUnsavedChanges);

  function handleEditChange(assetId: number, values: AssetEditFormValues) {
    setPendingChanges((prev) => new Map(prev).set(assetId, values));
  }

  function handleRepairChange(
    repairId: number,
    dto: Partial<UpdateRecreationAssetRepairDto>,
  ) {
    setPendingRepairChanges((prev) => {
      const updated = new Map(prev);
      updated.set(repairId, { ...updated.get(repairId), ...dto });
      return updated;
    });
  }

  function handleNewRepairChange(
    assetId: number,
    form: RepairFormState | null,
  ) {
    setPendingNewRepairs((prev) => {
      const updated = new Map(prev);
      if (form) {
        updated.set(assetId, form);
      } else {
        updated.delete(assetId);
      }
      return updated;
    });
  }

  // used by save, cancel and delete-last-asset, none of which should warn
  function navigateToView() {
    allowNavigation();
    setSaveAttemptCount(0);
    void navigate({
      to: ROUTE_PATHS.REC_RESOURCE_ASSETS,
      params: { id: recResourceId },
    });
  }

  function handleOpenInspectionEdit() {
    setInspectionDate(toDateInputValue(resource?.last_rec_inspection_date));
    setDangerTreeDate(toDateInputValue(resource?.last_hzrd_tree_assess_date));
    setIsEditingInspections(true);
  }

  async function handleSaveInspections() {
    if (!recResourceId) return;
    setIsSavingInspections(true);
    try {
      await updateResource({
        recResourceId,
        updateRecreationResourceDto: buildInspectionDatesDto(
          inspectionDate,
          dangerTreeDate,
        ),
      });
      setIsEditingInspections(false);
    } finally {
      setIsSavingInspections(false);
    }
  }

  async function handleSave() {
    if (!recResourceId) return;

    setSaveAttemptCount((count) => count + 1);

    // an opened but untouched add-repair form isn't a change
    const newRepairs = Array.from(pendingNewRepairs.entries()).filter(
      ([, form]) => !isRepairFormEmpty(form),
    );

    if (
      pendingChanges.size === 0 &&
      pendingRepairChanges.size === 0 &&
      newRepairs.length === 0
    ) {
      if (hasImmediateChanges) {
        setHasImmediateChanges(false);
        navigateToView();
        return;
      }

      addErrorNotification('No changes to save.', 'saveAssets-no-changes');
      return;
    }

    for (const [, values] of pendingChanges) {
      const coordinateError = getCoordinateValidationError(values);
      if (coordinateError) {
        return;
      }
    }

    // errors show inline on the add-repair form
    if (
      newRepairs.some(
        ([, form]) => !form.repairCode || hasRepairFormStationErrors(form),
      )
    ) {
      return;
    }

    setIsSaving(true);
    try {
      await Promise.all([
        ...Array.from(pendingChanges.entries()).map(([assetId, values]) =>
          updateAsset({
            assetId,
            recResourceId,
            dto: buildAssetUpdateDto(values),
          }),
        ),
        ...Array.from(pendingRepairChanges.entries()).map(([repairId, dto]) =>
          updateRepair({ repairId, recResourceId, dto }),
        ),
        ...newRepairs.map(([assetId, form]) =>
          createRepair({
            assetId,
            recResourceId,
            dto: buildRepairMutationDto(form),
          }),
        ),
      ]);
      setHasImmediateChanges(false);
      navigateToView();
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteAsset(assetId: number, mode?: AssetDeleteMode) {
    if (!recResourceId) return;

    try {
      await deleteAssetWithLinkedChildren({
        assets,
        assetId,
        mode,
        recResourceId,
        updateAsset,
        deleteAssetMutation,
      });
      // Only remove pending changes for the deleted asset, preserve edits for other assets
      setPendingChanges((prev) => buildPendingAssetChanges(prev, assetId));
      // Also remove any pending repair changes for repairs belonging to this asset
      setPendingRepairChanges((prev) => {
        return buildPendingAssetRepairChanges(prev, assets, assetId);
      });
      handleNewRepairChange(assetId, null);
      setHasImmediateChanges(true);

      const deletedAsset = assets?.find((a) => a.asset_id === assetId);
      const isLastAssetInEditedGroup =
        !!editGroup &&
        deletedAsset !== undefined &&
        String(deletedAsset.asset_code) === editGroup &&
        !(assets ?? []).some(
          (asset) =>
            asset.asset_id !== assetId &&
            asset.asset_code === deletedAsset.asset_code,
        );

      if (isLastAssetInEditedGroup) {
        navigateToView();
      }
    } catch {}
  }

  return (
    <Stack direction="vertical" className="pb-4" gap={3}>
      {unsavedChangesModal}
      <div className="d-flex justify-content-between align-items-center gap-3">
        <h2 className="mb-0">Assets</h2>
        <div className="d-flex align-items-center gap-2">
          <Dropdown>
            <Dropdown.Toggle variant="primary" id="assets-actions-dropdown">
              Actions
            </Dropdown.Toggle>
            <Dropdown.Menu align="end">
              <Dropdown.Item
                onClick={handleOpenInspectionEdit}
                disabled={isEditingInspections || !!editGroup}
              >
                Edit inspection dates
              </Dropdown.Item>
            </Dropdown.Menu>
          </Dropdown>
        </div>
      </div>

      {isEditingInspections && (
        <InspectionDatesEdit
          currentInspectionDate={resource?.last_rec_inspection_date}
          currentDangerTreeDate={resource?.last_hzrd_tree_assess_date}
          inspectionDate={inspectionDate}
          dangerTreeDate={dangerTreeDate}
          isSaving={isSavingInspections}
          onInspectionDateChange={setInspectionDate}
          onDangerTreeDateChange={setDangerTreeDate}
          onSave={() => void handleSaveInspections()}
          onCancel={() => setIsEditingInspections(false)}
        />
      )}

      <AssetSummaryCards summary={summary} />

      {isAssetsLoading ? (
        <div className="d-flex justify-content-center py-5">
          <Spinner
            animation="border"
            role="status"
            aria-label="Loading assets"
          />
        </div>
      ) : isAssetsError ? (
        <div className="text-muted py-3">
          Unable to load assets right now. Please try again later.
        </div>
      ) : (
        <>
          <div className="d-flex justify-content-between align-items-center gap-3 asset-summary-toolbar">
            <div className="d-flex align-items-center gap-2">
              <h3 className="asset-summary-heading mb-0">Asset summary</h3>
              {hasCampsites && (
                <ToggleButtonGroup
                  type="radio"
                  name="asset-group-mode"
                  value="type"
                  onChange={() => {}}
                >
                  <ToggleButton
                    id="asset-group-mode-type"
                    value="type"
                    variant="outline-primary"
                    size="sm"
                    className="asset-group-toggle"
                    disabled
                  >
                    <img
                      alt=""
                      src={assetType}
                      height={16}
                      width={15}
                      className="me-2"
                    />
                    By type
                  </ToggleButton>
                  <ToggleButton
                    id="asset-group-mode-campsite"
                    value="campsite"
                    variant="outline-primary"
                    size="sm"
                    className="asset-group-toggle"
                    disabled
                  >
                    <img
                      alt=""
                      src={campingType}
                      height={16}
                      width={15}
                      className="me-2"
                    />
                    By campsite
                  </ToggleButton>
                </ToggleButtonGroup>
              )}
            </div>
            <div className="d-flex align-items-center gap-2 asset-summary-action-buttons">
              <CustomButton
                variant="secondary"
                className="asset-summary-action-btn"
                leftIcon={<FontAwesomeIcon icon={faPlus as any} />}
                disabled={!editGroup}
                onClick={() => {
                  // Navigate to RecResourceAssetsSection's add repair modal
                  // For now, this is a placeholder - the feature should be implemented in RecResourceAssetsSection
                }}
              >
                Add repair
              </CustomButton>
            </div>
          </div>

          <Stack direction="vertical" gap={3}>
            {typeGroups.map((group) => {
              const groupKey = String(group.structureCode);
              const isEditing = editGroup === groupKey;

              if (isEditing) {
                return (
                  <AssetTypeCardEdit
                    key={groupKey}
                    eventKey={groupKey}
                    description={group.description}
                    count={group.count}
                    totalValue={group.totalValue}
                    activeRepairsCount={group.activeRepairsCount}
                    onCancel={navigateToView}
                    onSave={handleSave}
                    isSaving={isSaving}
                  >
                    <Stack direction="vertical" gap={2}>
                      {group.assets.map((asset) => (
                        <AssetCardEdit
                          key={asset.asset_id}
                          asset={asset}
                          repairCodes={repairCodes}
                          assetCodes={assetCodes ?? []}
                          campsites={campsiteGroups}
                          linkedAssetCount={
                            (assets ?? []).filter(
                              (a) => a.parent_id === asset.asset_id,
                            ).length
                          }
                          recResourceId={recResourceId}
                          onChange={handleEditChange}
                          saveAttemptCount={saveAttemptCount}
                          onRepairChange={handleRepairChange}
                          onNewRepairChange={handleNewRepairChange}
                          onDelete={handleDeleteAsset}
                        />
                      ))}
                    </Stack>
                  </AssetTypeCardEdit>
                );
              }

              return (
                <AssetTypeCard
                  key={groupKey}
                  eventKey={groupKey}
                  description={group.description}
                  count={group.count}
                  totalValue={group.totalValue}
                  activeRepairsCount={group.activeRepairsCount}
                  isDisabled={!!editGroup}
                  onEdit={() =>
                    void navigate({
                      to: ROUTE_PATHS.REC_RESOURCE_ASSETS_EDIT,
                      params: { id: recResourceId },
                      search: { editGroup: groupKey },
                    })
                  }
                >
                  <Stack direction="vertical" gap={2}>
                    {group.assets.map((asset) => (
                      <AssetCard
                        key={asset.asset_id}
                        asset={asset}
                        repairCodes={repairCodes}
                        assetCodes={assetCodes ?? []}
                        recResourceId={recResourceId}
                        isAddRepairDisabled={!!editGroup}
                        campsites={campsiteGroups}
                      />
                    ))}
                  </Stack>
                </AssetTypeCard>
              );
            })}
          </Stack>
        </>
      )}
    </Stack>
  );
}

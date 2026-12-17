import { RecResourceAssetsEditPage } from '@/pages/rec-resource-page/RecResourceAssetsEditPage';
import { ROUTE_PATHS } from '@/constants/routes';
import { addErrorNotification } from '@/store/notificationStore';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import type { RepairFormState } from '@/pages/rec-resource-page/components/RecResourceAssetsSection/repairShared';
import type { AssetEditFormValues } from '@/pages/rec-resource-page/components/RecResourceAssetsSection/AssetCardEdit';
import type {
  Asset,
  AssetCode,
} from '@/pages/rec-resource-page/components/RecResourceAssetsSection/types';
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
import {
  validateLatitude,
  validateLongitude,
} from '@/utils/coordinateValidation';
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@tanstack/react-router')>();
  return {
    ...actual,
    useNavigate: vi.fn(),
    useParams: vi.fn(),
    useSearch: vi.fn(),
  };
});

const mockAllowNavigation = vi.fn();
vi.mock('@/hooks/useUnsavedChangesGuard', () => ({
  useUnsavedChangesGuard: vi.fn(() => ({
    allowNavigation: mockAllowNavigation,
    unsavedChangesModal: null,
  })),
}));

vi.mock('@/services/hooks/recreation-resource-admin', () => ({
  useCreateAssetRepair: vi.fn(),
  useDeleteAsset: vi.fn(),
  useGetAssetCodes: vi.fn(),
  useGetAssetsByRecResourceId: vi.fn(),
  useGetRecreationResourceById: vi.fn(),
  useGetRepairCodes: vi.fn(),
  useUpdateAsset: vi.fn(),
  useUpdateAssetRepair: vi.fn(),
  useUpdateRecreationResource: vi.fn(),
}));

vi.mock('@/store/notificationStore', () => ({
  addErrorNotification: vi.fn(),
  addSuccessNotification: vi.fn(),
}));

vi.mock(
  '@/pages/rec-resource-page/components/RecResourceAssetsSection/InspectionDatesEdit',
  () => ({
    InspectionDatesEdit: ({
      onInspectionDateChange,
      onDangerTreeDateChange,
      onSave,
      onCancel,
    }: any) => (
      <div data-testid="inspection-dates-edit">
        <button onClick={() => onInspectionDateChange('2026-04-01')}>
          set-inspection-date
        </button>
        <button onClick={() => onDangerTreeDateChange('2026-04-02')}>
          set-danger-date
        </button>
        <button onClick={onSave}>save-inspections</button>
        <button onClick={onCancel}>cancel-inspections</button>
      </div>
    ),
  }),
);

vi.mock(
  '@/pages/rec-resource-page/components/RecResourceAssetsSection/AssetSummaryCards',
  () => ({
    AssetSummaryCards: () => <div data-testid="asset-summary-cards" />,
  }),
);

vi.mock(
  '@/pages/rec-resource-page/components/RecResourceAssetsSection/AssetTypeCard',
  () => ({
    AssetTypeCard: ({ eventKey, onEdit, children }: any) => (
      <div data-testid={`asset-type-card-${eventKey}`}>
        <button onClick={onEdit}>edit-group-{eventKey}</button>
        {children}
      </div>
    ),
  }),
);

vi.mock(
  '@/pages/rec-resource-page/components/RecResourceAssetsSection/AssetTypeCardEdit',
  () => ({
    AssetTypeCardEdit: ({ eventKey, onSave, onCancel, children }: any) => (
      <div data-testid={`asset-type-card-edit-${eventKey}`}>
        <button onClick={onSave}>save-group-{eventKey}</button>
        <button onClick={onCancel}>cancel-group-{eventKey}</button>
        {children}
      </div>
    ),
  }),
);

vi.mock(
  '@/pages/rec-resource-page/components/RecResourceAssetsSection/AssetCard',
  () => ({
    AssetCard: ({ asset, assetCodes: codes }: any) => (
      <div>
        <span>asset-view-{asset.asset_id}</span>
        <span data-testid={`asset-view-codes-${asset.asset_id}`}>
          {(codes ?? []).map((code: any) => code.description).join(',')}
        </span>
      </div>
    ),
  }),
);

const EMPTY_FORM: RepairFormState = {
  repairCode: '',
  estimatedCost: '',
  actualCost: '',
  completedDate: '',
  startStation: '',
  endStation: '',
};
let queuedNewRepair: RepairFormState = EMPTY_FORM;

let queuedAssetPayload: AssetEditFormValues = {
  asset_comment: 'Updated comment',
  asset_length: '11',
  asset_width: '',
  asset_area: '33.5',
  longitude: '-123.4',
  latitude: '49.2',
  actual_value: '88.1',
  parent_id: '',
};

vi.mock(
  '@/pages/rec-resource-page/components/RecResourceAssetsSection/AssetCardEdit',
  () => ({
    AssetCardEdit: ({
      asset,
      onChange,
      onRepairChange,
      onNewRepairChange,
      onDelete,
      saveAttemptCount = 0,
    }: any) => {
      const latitudeError =
        saveAttemptCount > 0
          ? validateLatitude(queuedAssetPayload.latitude)
          : '';
      const longitudeError =
        saveAttemptCount > 0
          ? validateLongitude(queuedAssetPayload.longitude)
          : '';

      return (
        <div>
          <button onClick={() => onChange(asset.asset_id, queuedAssetPayload)}>
            queue-asset-{asset.asset_id}
          </button>
          <button
            onClick={() =>
              onRepairChange?.(700 + asset.asset_id, {
                estimated_repair_cost: 45,
              })
            }
          >
            queue-repair-{asset.asset_id}
          </button>
          <button
            onClick={() => onNewRepairChange?.(asset.asset_id, queuedNewRepair)}
          >
            queue-new-repair-{asset.asset_id}
          </button>
          <button onClick={() => onNewRepairChange?.(asset.asset_id, null)}>
            clear-new-repair-{asset.asset_id}
          </button>
          {onDelete && (
            <>
              <button onClick={() => onDelete(asset.asset_id)}>
                delete-asset-{asset.asset_id}
              </button>
              <button
                onClick={() => onDelete(asset.asset_id, 'unassign-children')}
              >
                delete-unassign-{asset.asset_id}
              </button>
              <button
                onClick={() => onDelete(asset.asset_id, 'delete-with-campsite')}
              >
                delete-cascade-{asset.asset_id}
              </button>
            </>
          )}
          {latitudeError && <div>{latitudeError}</div>}
          {longitudeError && <div>{longitudeError}</div>}
        </div>
      );
    },
  }),
);

function buildAsset(overrides: Partial<Asset> = {}): Asset {
  return {
    asset_id: 10,
    parent_id: null,
    rec_resource_id: 'REC123',
    asset_code: 100,
    asset_name: 'Bridge A',
    asset_tag: null,
    asset_comment: null,
    legacy_structure_id: null,
    asset_length: null,
    asset_width: null,
    asset_area: null,
    actual_value: null,
    installation_date: null,
    updated_by: null,
    updated_at: null,
    geometry_type_code: null,
    latitude: null,
    longitude: null,
    recreation_asset_repair: [],
    ...overrides,
  };
}

const assetCodes: AssetCode[] = [
  {
    asset_code: 100,
    description: 'Bridge',
    has_length: true,
    has_width: true,
    has_area: true,
    default_value: 10,
  },
];

describe('RecResourceAssetsEditPage', () => {
  const mockNavigate = vi.fn();
  const mockUpdateAsset = vi.fn().mockResolvedValue(undefined);
  const mockUpdateRepair = vi.fn().mockResolvedValue(undefined);
  const mockUpdateResource = vi.fn().mockResolvedValue(undefined);
  const mockDeleteAsset = vi.fn().mockResolvedValue(undefined);
  const mockCreateRepair = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    vi.clearAllMocks();
    queuedAssetPayload = {
      asset_comment: 'Updated comment',
      asset_length: '11',
      asset_width: '',
      asset_area: '33.5',
      longitude: '-123.4',
      latitude: '49.2',
      actual_value: '88.1',
      parent_id: '',
    };

    vi.mocked(useParams).mockReturnValue({ id: 'REC123' } as any);
    vi.mocked(useSearch).mockReturnValue({} as any);
    vi.mocked(useNavigate).mockReturnValue(mockNavigate as any);

    vi.mocked(useGetAssetsByRecResourceId).mockReturnValue({
      data: [buildAsset()],
      isLoading: false,
      isError: false,
    } as any);
    vi.mocked(useGetAssetCodes).mockReturnValue({ data: assetCodes } as any);
    vi.mocked(useGetRepairCodes).mockReturnValue({ data: [] } as any);
    vi.mocked(useGetRecreationResourceById).mockReturnValue({
      data: {
        last_rec_inspection_date: '2026-03-15T00:00:00.000Z',
        last_hzrd_tree_assess_date: '2026-03-16T00:00:00.000Z',
      },
    } as any);

    vi.mocked(useDeleteAsset).mockReturnValue({
      mutateAsync: mockDeleteAsset,
    } as any);
    vi.mocked(useUpdateAsset).mockReturnValue({
      mutateAsync: mockUpdateAsset,
    } as any);
    vi.mocked(useCreateAssetRepair).mockReturnValue({
      mutateAsync: mockCreateRepair,
    } as any);
    queuedNewRepair = {
      ...EMPTY_FORM,
      repairCode: 'R1',
      estimatedCost: '120',
    };
    vi.mocked(useUpdateAssetRepair).mockReturnValue({
      mutateAsync: mockUpdateRepair,
    } as any);
    vi.mocked(useUpdateRecreationResource).mockReturnValue({
      mutateAsync: mockUpdateResource,
    } as any);
  });

  it('shows loading state while assets are loading', () => {
    vi.mocked(useGetAssetsByRecResourceId).mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
    } as any);

    render(<RecResourceAssetsEditPage />);

    expect(
      screen.getByRole('status', { name: 'Loading assets' }),
    ).toBeInTheDocument();
  });

  it('shows error state when assets fail to load', () => {
    vi.mocked(useGetAssetsByRecResourceId).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
    } as any);

    render(<RecResourceAssetsEditPage />);

    expect(
      screen.getByText(
        'Unable to load assets right now. Please try again later.',
      ),
    ).toBeInTheDocument();
  });

  it('navigates to edit mode when a type group Edit action is triggered', async () => {
    const user = userEvent.setup();

    render(<RecResourceAssetsEditPage />);

    await user.click(screen.getByRole('button', { name: 'edit-group-100' }));

    expect(mockNavigate).toHaveBeenCalledWith({
      replace: true,
      to: ROUTE_PATHS.REC_RESOURCE_ASSETS_EDIT,
      params: { id: 'REC123' },
      search: { editGroup: '100' },
    });
  });

  // AssetCard needs the code list to resolve default values and to tell whether
  // the asset is a trail (which decides if repair stations are shown).
  it('passes asset codes through to the view mode AssetCard', () => {
    render(<RecResourceAssetsEditPage />);

    expect(screen.getByTestId('asset-view-codes-10')).toHaveTextContent(
      'Bridge',
    );
  });

  it('saves queued asset and repair changes in edit mode, then navigates back to assets', async () => {
    const user = userEvent.setup();
    vi.mocked(useSearch).mockReturnValue({ editGroup: '100' } as any);

    render(<RecResourceAssetsEditPage />);

    await user.click(screen.getByRole('button', { name: 'queue-asset-10' }));
    await user.click(screen.getByRole('button', { name: 'queue-repair-10' }));
    await user.click(screen.getByRole('button', { name: 'save-group-100' }));

    await waitFor(() => {
      expect(mockUpdateAsset).toHaveBeenCalledWith({
        assetId: 10,
        recResourceId: 'REC123',
        dto: {
          asset_comment: 'Updated comment',
          asset_length: 11,
          asset_width: undefined,
          asset_area: 33.5,
          actual_value: 88.1,
          latitude: 49.2,
          longitude: -123.4,
          geometry_type_code: 'PT',
          parent_id: null,
        },
      });
      expect(mockUpdateRepair).toHaveBeenCalledWith({
        repairId: 710,
        recResourceId: 'REC123',
        dto: { estimated_repair_cost: 45 },
      });
      expect(mockNavigate).toHaveBeenCalledWith({
        replace: true,
        to: ROUTE_PATHS.REC_RESOURCE_ASSETS,
        params: { id: 'REC123' },
      });
    });
  });

  it('shows a submit-time longitude validation error below the field and blocks save for invalid grouped edits', async () => {
    const user = userEvent.setup();
    queuedAssetPayload = {
      ...queuedAssetPayload,
      longitude: '-181',
    };

    vi.mocked(useSearch).mockReturnValue({ editGroup: '100' } as any);

    render(<RecResourceAssetsEditPage />);

    await user.click(screen.getByRole('button', { name: 'queue-asset-10' }));
    await user.click(screen.getByRole('button', { name: 'save-group-100' }));

    expect(
      await screen.findByText('Must be between -180 and 180'),
    ).toBeInTheDocument();
    expect(mockUpdateAsset).not.toHaveBeenCalled();
  });

  it('opens inspection edit and saves inspection dates', async () => {
    const user = userEvent.setup();

    render(<RecResourceAssetsEditPage />);

    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(
      screen.getByRole('button', { name: 'Edit inspection dates' }),
    );

    expect(screen.getByTestId('inspection-dates-edit')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'set-inspection-date' }),
    );
    await user.click(screen.getByRole('button', { name: 'set-danger-date' }));
    await user.click(screen.getByRole('button', { name: 'save-inspections' }));

    await waitFor(() => {
      expect(mockUpdateResource).toHaveBeenCalledWith({
        recResourceId: 'REC123',
        updateRecreationResourceDto: {
          last_rec_inspection_date: '2026-04-01',
          last_hzrd_tree_assess_date: '2026-04-02',
        },
      });
    });
  });

  it('disables edit inspection dates action while a type group is in edit mode', async () => {
    const user = userEvent.setup();
    vi.mocked(useSearch).mockReturnValue({ editGroup: '100' } as any);

    render(<RecResourceAssetsEditPage />);

    await user.click(screen.getByRole('button', { name: 'Actions' }));
    expect(
      screen.getByRole('button', { name: 'Edit inspection dates' }),
    ).toHaveClass('disabled');
  });

  it('does not save changes when recResourceId is missing', async () => {
    const user = userEvent.setup();
    vi.mocked(useParams).mockReturnValue({ id: undefined } as any);
    vi.mocked(useSearch).mockReturnValue({ editGroup: '100' } as any);

    render(<RecResourceAssetsEditPage />);

    await user.click(screen.getByRole('button', { name: 'queue-asset-10' }));
    await user.click(screen.getByRole('button', { name: 'save-group-100' }));

    expect(mockUpdateAsset).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('deletes an edited asset and clears its queued repair changes', async () => {
    const user = userEvent.setup();
    const repairedAsset = buildAsset({
      asset_id: 10,
      recreation_asset_repair: [
        {
          repair_id: 710,
          asset_id: 10,
          recreation_remed_repair_code: 'R1',
          estimated_repair_cost: null,
          actual_repair_cost: null,
          repair_completed_date: null,
          urgency: null,
          trail_segment_start: null,
          trail_segment_end: null,
          created_by: null,
          created_at: null,
          updated_by: null,
          updated_at: null,
        },
      ],
    });
    vi.mocked(useGetAssetsByRecResourceId).mockReturnValue({
      data: [repairedAsset],
      isLoading: false,
      isError: false,
    } as any);
    vi.mocked(useSearch).mockReturnValue({ editGroup: '100' } as any);

    render(<RecResourceAssetsEditPage />);

    await user.click(screen.getByRole('button', { name: 'queue-asset-10' }));
    await user.click(screen.getByRole('button', { name: 'queue-repair-10' }));
    await user.click(screen.getByRole('button', { name: 'delete-asset-10' }));

    await waitFor(() => {
      expect(mockDeleteAsset).toHaveBeenCalledWith({
        recResourceId: 'REC123',
        assetId: 10,
      });
    });
  });

  it('does not show the no-changes error after a successful delete-only action', async () => {
    const user = userEvent.setup();
    const asset = buildAsset({ asset_id: 10 });
    vi.mocked(useGetAssetsByRecResourceId).mockReturnValue({
      data: [asset],
      isLoading: false,
      isError: false,
    } as any);
    vi.mocked(useSearch).mockReturnValue({ editGroup: '100' } as any);

    render(<RecResourceAssetsEditPage />);

    await user.click(screen.getByRole('button', { name: 'delete-asset-10' }));
    await user.click(screen.getByRole('button', { name: 'save-group-100' }));

    await waitFor(() => {
      expect(mockDeleteAsset).toHaveBeenCalledWith({
        recResourceId: 'REC123',
        assetId: 10,
      });
      expect(mockNavigate).toHaveBeenCalledWith({
        replace: true,
        to: ROUTE_PATHS.REC_RESOURCE_ASSETS,
        params: { id: 'REC123' },
      });
    });
    expect(screen.queryByText('No changes to save.')).not.toBeInTheDocument();
  });

  it('unassigns linked children before deleting a parent asset', async () => {
    const user = userEvent.setup();
    const parent = buildAsset({ asset_id: 10 });
    const child = buildAsset({ asset_id: 20, parent_id: 10 });
    vi.mocked(useGetAssetsByRecResourceId).mockReturnValue({
      data: [parent, child],
      isLoading: false,
      isError: false,
    } as any);
    vi.mocked(useSearch).mockReturnValue({ editGroup: '100' } as any);

    render(<RecResourceAssetsEditPage />);

    await user.click(
      screen.getByRole('button', { name: 'delete-unassign-10' }),
    );

    await waitFor(() => {
      expect(mockUpdateAsset).toHaveBeenCalledWith({
        assetId: 20,
        recResourceId: 'REC123',
        dto: { parent_id: null },
      });
      expect(mockDeleteAsset).toHaveBeenCalledWith({
        recResourceId: 'REC123',
        assetId: 10,
      });
    });
  });

  it('deletes linked children before deleting a parent asset when cascading', async () => {
    const user = userEvent.setup();
    const parent = buildAsset({ asset_id: 10 });
    const child = buildAsset({ asset_id: 20, parent_id: 10 });
    vi.mocked(useGetAssetsByRecResourceId).mockReturnValue({
      data: [parent, child],
      isLoading: false,
      isError: false,
    } as any);
    vi.mocked(useSearch).mockReturnValue({ editGroup: '100' } as any);

    render(<RecResourceAssetsEditPage />);

    await user.click(screen.getByRole('button', { name: 'delete-cascade-10' }));

    await waitFor(() => {
      expect(mockDeleteAsset).toHaveBeenCalledWith({
        recResourceId: 'REC123',
        assetId: 20,
      });
      expect(mockDeleteAsset).toHaveBeenCalledWith({
        recResourceId: 'REC123',
        assetId: 10,
      });
    });
  });

  it('returns to the asset list when the deleted asset was the last item in the edited type group', async () => {
    const user = userEvent.setup();
    vi.mocked(useSearch).mockReturnValue({ editGroup: '100' } as any);

    render(<RecResourceAssetsEditPage />);

    await user.click(screen.getByRole('button', { name: 'delete-asset-10' }));

    await waitFor(() => {
      expect(mockDeleteAsset).toHaveBeenCalledWith({
        recResourceId: 'REC123',
        assetId: 10,
      });
      expect(mockNavigate).toHaveBeenCalledWith({
        replace: true,
        to: ROUTE_PATHS.REC_RESOURCE_ASSETS,
        params: { id: 'REC123' },
      });
    });
  });

  describe('unsaved new repairs', () => {
    beforeEach(() => {
      vi.mocked(useSearch).mockReturnValue({ editGroup: '100' } as any);
    });

    const lastGuardArg = () =>
      vi.mocked(useUnsavedChangesGuard).mock.lastCall?.[0];

    it('creates a drafted repair on the main Save and navigates back', async () => {
      const user = userEvent.setup();
      render(<RecResourceAssetsEditPage />);

      await user.click(
        screen.getByRole('button', { name: 'queue-new-repair-10' }),
      );
      await user.click(screen.getByRole('button', { name: 'save-group-100' }));

      await waitFor(() => {
        expect(mockCreateRepair).toHaveBeenCalledWith({
          assetId: 10,
          recResourceId: 'REC123',
          dto: {
            recreation_remed_repair_code: 'R1',
            estimated_repair_cost: 120,
            actual_repair_cost: null,
            repair_completed_date: null,
            trail_segment_start: null,
            trail_segment_end: null,
          },
        });
        expect(mockNavigate).toHaveBeenCalledWith({
          replace: true,
          to: ROUTE_PATHS.REC_RESOURCE_ASSETS,
          params: { id: 'REC123' },
        });
      });
      expect(mockUpdateAsset).not.toHaveBeenCalled();
      expect(mockAllowNavigation).toHaveBeenCalled();
    });

    it('saves a drafted repair alongside asset edits', async () => {
      const user = userEvent.setup();
      render(<RecResourceAssetsEditPage />);

      await user.click(screen.getByRole('button', { name: 'queue-asset-10' }));
      await user.click(
        screen.getByRole('button', { name: 'queue-new-repair-10' }),
      );
      await user.click(screen.getByRole('button', { name: 'save-group-100' }));

      await waitFor(() => {
        expect(mockUpdateAsset).toHaveBeenCalledTimes(1);
        expect(mockCreateRepair).toHaveBeenCalledTimes(1);
      });
    });

    it('blocks Save when a drafted repair has data but no type', async () => {
      const user = userEvent.setup();
      queuedNewRepair = { ...EMPTY_FORM, estimatedCost: '50' };
      render(<RecResourceAssetsEditPage />);

      await user.click(
        screen.getByRole('button', { name: 'queue-new-repair-10' }),
      );
      await user.click(screen.getByRole('button', { name: 'save-group-100' }));

      expect(mockCreateRepair).not.toHaveBeenCalled();
      expect(mockNavigate).not.toHaveBeenCalled();
    });

    it('blocks Save when a drafted repair has an invalid station', async () => {
      const user = userEvent.setup();
      queuedNewRepair = {
        ...EMPTY_FORM,
        repairCode: 'R1',
        startStation: 'not a coordinate',
      };
      render(<RecResourceAssetsEditPage />);

      await user.click(
        screen.getByRole('button', { name: 'queue-new-repair-10' }),
      );
      await user.click(screen.getByRole('button', { name: 'save-group-100' }));

      expect(mockCreateRepair).not.toHaveBeenCalled();
      expect(mockNavigate).not.toHaveBeenCalled();
    });

    it('treats an untouched draft as no change', async () => {
      const user = userEvent.setup();
      queuedNewRepair = EMPTY_FORM;
      render(<RecResourceAssetsEditPage />);

      await user.click(
        screen.getByRole('button', { name: 'queue-new-repair-10' }),
      );
      expect(lastGuardArg()).toBe(false);

      await user.click(screen.getByRole('button', { name: 'save-group-100' }));

      expect(addErrorNotification).toHaveBeenCalledWith(
        'No changes to save.',
        'saveAssets-no-changes',
      );
      expect(mockCreateRepair).not.toHaveBeenCalled();
    });

    it('drops a cleared draft', async () => {
      const user = userEvent.setup();
      render(<RecResourceAssetsEditPage />);

      await user.click(
        screen.getByRole('button', { name: 'queue-new-repair-10' }),
      );
      await user.click(
        screen.getByRole('button', { name: 'clear-new-repair-10' }),
      );
      await user.click(screen.getByRole('button', { name: 'save-group-100' }));

      expect(mockCreateRepair).not.toHaveBeenCalled();
    });

    it('drops the draft of a deleted asset', async () => {
      const user = userEvent.setup();
      vi.mocked(useGetAssetsByRecResourceId).mockReturnValue({
        data: [buildAsset({ asset_id: 10 }), buildAsset({ asset_id: 11 })],
        isLoading: false,
        isError: false,
      } as any);
      render(<RecResourceAssetsEditPage />);

      await user.click(
        screen.getByRole('button', { name: 'queue-new-repair-10' }),
      );
      await user.click(screen.getByRole('button', { name: 'delete-asset-10' }));
      await waitFor(() => expect(mockDeleteAsset).toHaveBeenCalled());
      await waitFor(() => expect(lastGuardArg()).toBe(false));
    });
  });

  describe('unsaved changes guard', () => {
    const lastGuardArg = () =>
      vi.mocked(useUnsavedChangesGuard).mock.lastCall?.[0];

    beforeEach(() => {
      vi.mocked(useSearch).mockReturnValue({ editGroup: '100' } as any);
    });

    it('is clean until something is edited', () => {
      render(<RecResourceAssetsEditPage />);

      expect(lastGuardArg()).toBe(false);
    });

    it('is dirty after an asset edit', async () => {
      const user = userEvent.setup();
      render(<RecResourceAssetsEditPage />);

      await user.click(screen.getByRole('button', { name: 'queue-asset-10' }));

      expect(lastGuardArg()).toBe(true);
    });

    it('is dirty after an existing repair edit', async () => {
      const user = userEvent.setup();
      render(<RecResourceAssetsEditPage />);

      await user.click(screen.getByRole('button', { name: 'queue-repair-10' }));

      expect(lastGuardArg()).toBe(true);
    });

    it('is dirty after a new repair draft with data', async () => {
      const user = userEvent.setup();
      render(<RecResourceAssetsEditPage />);

      await user.click(
        screen.getByRole('button', { name: 'queue-new-repair-10' }),
      );

      expect(lastGuardArg()).toBe(true);
    });

    it('lets Cancel through without a warning', async () => {
      const user = userEvent.setup();
      render(<RecResourceAssetsEditPage />);

      await user.click(screen.getByRole('button', { name: 'queue-asset-10' }));
      await user.click(
        screen.getByRole('button', { name: 'cancel-group-100' }),
      );

      expect(mockAllowNavigation).toHaveBeenCalled();
      expect(mockNavigate).toHaveBeenCalledWith({
        replace: true,
        to: ROUTE_PATHS.REC_RESOURCE_ASSETS,
        params: { id: 'REC123' },
      });
    });

    it('does not bypass the guard when Save is blocked by validation', async () => {
      const user = userEvent.setup();
      queuedNewRepair = { ...EMPTY_FORM, actualCost: '9' };
      render(<RecResourceAssetsEditPage />);

      await user.click(
        screen.getByRole('button', { name: 'queue-new-repair-10' }),
      );
      await user.click(screen.getByRole('button', { name: 'save-group-100' }));

      expect(mockAllowNavigation).not.toHaveBeenCalled();
      expect(lastGuardArg()).toBe(true);
    });
  });
});

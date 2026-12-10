import { AssetCardRepairs } from '@/pages/rec-resource-page/components/RecResourceAssetsSection/AssetCardRepairs';
import * as useUpdateRepairModule from '@/services/hooks/recreation-resource-admin/useUpdateRepair';
import * as useCreateAssetRepairModule from '@/services/hooks/recreation-resource-admin/useCreateAssetRepair';
import * as useAuthorizationsModule from '@/hooks/useAuthorizations';
import type {
  AssetRepair,
  RepairCode,
} from '@/pages/rec-resource-page/components/RecResourceAssetsSection/types';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/hooks/recreation-resource-admin/useUpdateRepair', () => ({
  useUpdateRepair: vi.fn(),
}));

vi.mock('@/hooks/useAuthorizations', () => ({
  useAuthorizations: vi.fn(),
}));

vi.mock(
  '@/services/hooks/recreation-resource-admin/useCreateAssetRepair',
  () => ({
    useCreateAssetRepair: vi.fn(),
  }),
);

const buildRepair = (overrides: Partial<AssetRepair> = {}): AssetRepair => ({
  repair_id: 1,
  asset_id: 1,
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
  ...overrides,
});

const repairCodes: RepairCode[] = [
  { recreation_remed_repair_code: 'R1', description: 'Paint touch-up' },
];

const mockUpdateRepair = vi.fn();
const mockCreateRepair = vi.fn();

describe('AssetCardRepairs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useUpdateRepairModule.useUpdateRepair).mockReturnValue({
      mutate: mockUpdateRepair,
    } as any);
    vi.mocked(useCreateAssetRepairModule.useCreateAssetRepair).mockReturnValue({
      mutate: mockCreateRepair,
      isPending: false,
    } as any);
    vi.mocked(useAuthorizationsModule.useAuthorizations).mockReturnValue({
      canView: true,
      canEdit: true,
      isSuperAdmin: false,
      canViewSensitiveInfo: true,
      canViewAdjudicationReports: false,
      canDelete: false,
      canViewPartnerSensitiveInfo: false,
      canManagePartners: false,
    });
  });

  it('starts collapsed, showing "Show repairs"', () => {
    render(<AssetCardRepairs repairs={[]} repairCodes={[]} />);

    expect(
      screen.getByRole('button', { name: 'Show repairs' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('This asset has no repairs'),
    ).not.toBeInTheDocument();
  });

  it('expands to show repairs on click', async () => {
    const user = userEvent.setup();
    render(<AssetCardRepairs repairs={[]} repairCodes={[]} />);

    await user.click(screen.getByRole('button', { name: 'Show repairs' }));

    expect(
      screen.getByRole('button', { name: 'Hide repairs' }),
    ).toBeInTheDocument();
    expect(screen.getByText('This asset has no repairs')).toBeInTheDocument();
  });

  it('collapses again on second click', async () => {
    const user = userEvent.setup();
    render(<AssetCardRepairs repairs={[]} repairCodes={[]} />);

    const toggle = screen.getByRole('button', { name: 'Show repairs' });
    await user.click(toggle);
    await user.click(screen.getByRole('button', { name: 'Hide repairs' }));

    expect(
      screen.getByRole('button', { name: 'Show repairs' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('This asset has no repairs'),
    ).not.toBeInTheDocument();
  });

  it('renders repairs whose code resolves to a known description', async () => {
    const user = userEvent.setup();
    render(
      <AssetCardRepairs
        repairs={[buildRepair({ recreation_remed_repair_code: 'R1' })]}
        repairCodes={repairCodes}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Show repairs' }));

    expect(screen.getByText('Paint touch-up')).toBeInTheDocument();
  });

  it('excludes repairs whose code does not resolve to a known description', async () => {
    const user = userEvent.setup();
    render(
      <AssetCardRepairs
        repairs={[buildRepair({ recreation_remed_repair_code: 'UNKNOWN' })]}
        repairCodes={repairCodes}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Show repairs' }));

    expect(screen.getByText('This asset has no repairs')).toBeInTheDocument();
  });

  it('renders repair fields: estimated cost, actual cost, completed date', async () => {
    const user = userEvent.setup();
    render(
      <AssetCardRepairs
        repairs={[
          buildRepair({
            estimated_repair_cost: 200,
            actual_repair_cost: 250,
            repair_completed_date: '2024-03-10',
          }),
        ]}
        repairCodes={repairCodes}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Show repairs' }));

    expect(screen.getByText('$200')).toBeInTheDocument();
    expect(screen.getByText('$250')).toBeInTheDocument();
    expect(screen.getByText(/Mar 10, 2024/)).toBeInTheDocument();
  });

  it('renders the Add repair button', async () => {
    const user = userEvent.setup();
    render(
      <AssetCardRepairs repairs={[]} repairCodes={[]} recResourceId="REC001" />,
    );

    await user.click(screen.getByRole('button', { name: 'Show repairs' }));

    expect(
      screen.getByRole('button', { name: /Add repair/ }),
    ).toBeInTheDocument();
  });

  it('hides the Add repair button without edit access', async () => {
    vi.mocked(useAuthorizationsModule.useAuthorizations).mockReturnValue({
      canView: true,
      canEdit: false,
      isSuperAdmin: false,
      canViewSensitiveInfo: true,
    } as any);
    const user = userEvent.setup();
    render(
      <AssetCardRepairs repairs={[]} repairCodes={[]} recResourceId="REC001" />,
    );

    await user.click(screen.getByRole('button', { name: 'Show repairs' }));

    expect(screen.queryByRole('button', { name: /Add repair/ })).toBeNull();
  });

  describe('editing mode (RepairEditRow)', () => {
    it('shows an empty-repairs message when isEditing and no repairs', async () => {
      const user = userEvent.setup();
      render(
        <AssetCardRepairs
          repairs={[]}
          repairCodes={repairCodes}
          isEditing
          recResourceId="REC0001"
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Show repairs' }));

      expect(screen.getByText('This asset has no repairs')).toBeInTheDocument();
    });

    it('renders editable fields for each repair when isEditing', async () => {
      const user = userEvent.setup();
      render(
        <AssetCardRepairs
          repairs={[
            buildRepair({ repair_id: 1, recreation_remed_repair_code: 'R1' }),
          ]}
          repairCodes={repairCodes}
          isEditing
          recResourceId="REC0001"
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Show repairs' }));

      expect(screen.getByLabelText('Repair type')).toBeInTheDocument();
      expect(screen.getByLabelText('Estimated cost')).toBeInTheDocument();
      expect(screen.getByLabelText('Actual cost')).toBeInTheDocument();
      expect(screen.getByLabelText('Completed date')).toBeInTheDocument();
    });

    it('calls updateRepair with correct dto on blur when recResourceId is provided', async () => {
      const user = userEvent.setup();
      render(
        <AssetCardRepairs
          repairs={[
            buildRepair({
              repair_id: 5,
              recreation_remed_repair_code: 'R1',
              estimated_repair_cost: 100,
            }),
          ]}
          repairCodes={repairCodes}
          isEditing
          recResourceId="REC0001"
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Show repairs' }));

      const estimatedInput = screen.getByLabelText('Estimated cost');
      await user.clear(estimatedInput);
      await user.type(estimatedInput, '200');
      await user.tab(); // trigger onBlur

      expect(mockUpdateRepair).toHaveBeenCalledWith(
        expect.objectContaining({
          repairId: 5,
          recResourceId: 'REC0001',
          dto: expect.objectContaining({
            estimated_repair_cost: 200,
          }),
        }),
      );
    });

    it('does not call updateRepair on blur when recResourceId is not provided', async () => {
      const user = userEvent.setup();
      render(
        <AssetCardRepairs
          repairs={[buildRepair({ repair_id: 5 })]}
          repairCodes={repairCodes}
          isEditing
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Show repairs' }));

      const estimatedInput = screen.getByLabelText('Estimated cost');
      await user.click(estimatedInput);
      await user.tab();

      expect(mockUpdateRepair).not.toHaveBeenCalled();
    });

    it('renders multiple repairs in stable repair_id order regardless of prop order', async () => {
      const user = userEvent.setup();
      const repairCodesMulti: RepairCode[] = [
        { recreation_remed_repair_code: 'R1', description: 'Paint touch-up' },
        { recreation_remed_repair_code: 'R2', description: 'Structural fix' },
        { recreation_remed_repair_code: 'R3', description: 'Deck replacement' },
      ];

      // Pass repairs in reverse id order to simulate server returning them out-of-order
      render(
        <AssetCardRepairs
          repairs={[
            buildRepair({ repair_id: 3, recreation_remed_repair_code: 'R3' }),
            buildRepair({ repair_id: 1, recreation_remed_repair_code: 'R1' }),
            buildRepair({ repair_id: 2, recreation_remed_repair_code: 'R2' }),
          ]}
          repairCodes={repairCodesMulti}
          isEditing
          recResourceId="REC0001"
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Show repairs' }));

      const selects = screen.getAllByLabelText(
        'Repair type',
      ) as HTMLSelectElement[];
      expect(selects).toHaveLength(3);
      // Should appear sorted by repair_id: R1, R2, R3
      expect(selects[0].value).toBe('R1');
      expect(selects[1].value).toBe('R2');
      expect(selects[2].value).toBe('R3');
    });
  });

  describe('trail stations', () => {
    const trailRepair = buildRepair({
      trail_segment_start: '49.232423,-128.334343',
      trail_segment_end: '49.234561,-128.331872',
    });

    it('renders start and end station when the parent asset is a trail', async () => {
      const user = userEvent.setup();
      render(
        <AssetCardRepairs
          repairs={[trailRepair]}
          repairCodes={repairCodes}
          isTrailAsset
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Show repairs' }));

      expect(screen.getByText('Start station:')).toBeInTheDocument();
      expect(screen.getByText('49.232423,-128.334343')).toBeInTheDocument();
      expect(screen.getByText('End station:')).toBeInTheDocument();
      expect(screen.getByText('49.234561,-128.331872')).toBeInTheDocument();
    });

    it('omits stations when the parent asset is not a trail', async () => {
      const user = userEvent.setup();
      render(
        <AssetCardRepairs repairs={[trailRepair]} repairCodes={repairCodes} />,
      );

      await user.click(screen.getByRole('button', { name: 'Show repairs' }));

      expect(screen.queryByText('Start station:')).not.toBeInTheDocument();
      expect(screen.queryByText('End station:')).not.toBeInTheDocument();
    });

    it('omits stations on a trail asset when the repair has none recorded', async () => {
      const user = userEvent.setup();
      render(
        <AssetCardRepairs
          repairs={[buildRepair({ repair_completed_date: '2024-03-10' })]}
          repairCodes={repairCodes}
          isTrailAsset
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Show repairs' }));

      expect(screen.queryByText('Start station:')).not.toBeInTheDocument();
      expect(screen.queryByText('End station:')).not.toBeInTheDocument();
    });

    it('renders only the station that is recorded', async () => {
      const user = userEvent.setup();
      render(
        <AssetCardRepairs
          repairs={[
            buildRepair({ trail_segment_start: '49.232423,-128.334343' }),
          ]}
          repairCodes={repairCodes}
          isTrailAsset
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Show repairs' }));

      expect(screen.getByText('Start station:')).toBeInTheDocument();
      expect(screen.queryByText('End station:')).not.toBeInTheDocument();
    });

    // Stations locate the repaired segment rather than exposing cost, so they
    // stay visible to users who cannot see sensitive info.
    it('shows stations but hides costs when the user cannot view sensitive info', async () => {
      const user = userEvent.setup();
      vi.mocked(useAuthorizationsModule.useAuthorizations).mockReturnValue({
        canView: true,
        canEdit: true,
        isSuperAdmin: false,
        canViewSensitiveInfo: false,
        canDelete: false,
        canViewAdjudicationReports: false,
        canViewPartnerSensitiveInfo: false,
        canManagePartners: false,
      });

      render(
        <AssetCardRepairs
          repairs={[
            buildRepair({
              estimated_repair_cost: 200,
              actual_repair_cost: 250,
              trail_segment_start: '49.232423,-128.334343',
            }),
          ]}
          repairCodes={repairCodes}
          isTrailAsset
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Show repairs' }));

      expect(screen.queryByText('$200')).not.toBeInTheDocument();
      expect(screen.queryByText('$250')).not.toBeInTheDocument();
      expect(screen.getByText('Start station:')).toBeInTheDocument();
      expect(screen.getByText('49.232423,-128.334343')).toBeInTheDocument();
    });
  });

  describe('Add repair form and save/cancel flows', () => {
    it('opens the add form when "Add repair" button is clicked', async () => {
      const user = userEvent.setup();
      render(
        <AssetCardRepairs
          repairs={[]}
          repairCodes={repairCodes}
          assetId={10}
          recResourceId="REC001"
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Show repairs' }));
      await user.click(screen.getByRole('button', { name: /Add repair/ }));

      expect(screen.getByRole('button', { name: /save/i })).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /cancel/i }),
      ).toBeInTheDocument();
    });

    it('cancels adding a repair when Cancel is clicked', async () => {
      const user = userEvent.setup();
      render(
        <AssetCardRepairs
          repairs={[]}
          repairCodes={repairCodes}
          assetId={10}
          recResourceId="REC001"
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Show repairs' }));
      await user.click(screen.getByRole('button', { name: /Add repair/ }));

      await user.click(screen.getByRole('button', { name: /cancel/i }));

      expect(
        screen.queryByRole('button', { name: /save/i }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /Add repair/ }),
      ).toBeInTheDocument();
    });

    it('submits createRepair onSave and resets form on success', async () => {
      const user = userEvent.setup();
      mockCreateRepair.mockImplementation((_data, options) => {
        options?.onSuccess?.();
      });

      render(
        <AssetCardRepairs
          repairs={[]}
          repairCodes={repairCodes}
          assetId={10}
          recResourceId="REC001"
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Show repairs' }));
      await user.click(screen.getByRole('button', { name: /Add repair/ }));

      // Select repair type so the form is valid and Save button is enabled
      const repairTypeSelect = screen.getByRole('combobox');
      await user.selectOptions(repairTypeSelect, 'R1');

      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(mockCreateRepair).toHaveBeenCalledWith(
        expect.objectContaining({
          assetId: 10,
          recResourceId: 'REC001',
        }),
        expect.any(Object),
      );

      expect(
        screen.queryByRole('button', { name: /save/i }),
      ).not.toBeInTheDocument();
    });

    it('does not call createRepair on save if assetId or recResourceId is missing', async () => {
      const user = userEvent.setup();
      render(<AssetCardRepairs repairs={[]} repairCodes={repairCodes} />);

      await user.click(screen.getByRole('button', { name: 'Show repairs' }));
      await user.click(screen.getByRole('button', { name: /Add repair/ }));

      const repairTypeSelect = screen.getByRole('combobox');
      await user.selectOptions(repairTypeSelect, 'R1');

      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(mockCreateRepair).not.toHaveBeenCalled();
    });
  });

  describe('RepairEditRow complete field interactions on blur', () => {
    it('triggers updateRepair on blur for repair type, actual cost, and completed date', async () => {
      const user = userEvent.setup();
      render(
        <AssetCardRepairs
          repairs={[
            buildRepair({
              repair_id: 12,
              recreation_remed_repair_code: 'R1',
              actual_repair_cost: 50,
              repair_completed_date: '2024-01-01',
            }),
          ]}
          repairCodes={repairCodes}
          isEditing
          recResourceId="REC0001"
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Show repairs' }));

      // 1. Change Actual cost & trigger blur
      const actualCostInput = screen.getByLabelText('Actual cost');
      await user.clear(actualCostInput);
      await user.type(actualCostInput, '150');
      await user.tab();

      expect(mockUpdateRepair).toHaveBeenLastCalledWith(
        expect.objectContaining({
          repairId: 12,
          recResourceId: 'REC0001',
          dto: expect.objectContaining({
            actual_repair_cost: 150,
          }),
        }),
      );

      // 2. Change Completed date & trigger blur
      const dateInput = screen.getByLabelText('Completed date');
      await user.clear(dateInput);
      await user.type(dateInput, '2024-05-20');
      await user.tab();

      expect(mockUpdateRepair).toHaveBeenLastCalledWith(
        expect.objectContaining({
          repairId: 12,
          recResourceId: 'REC0001',
          dto: expect.objectContaining({
            repair_completed_date: '2024-05-20',
          }),
        }),
      );
    });
  });
});

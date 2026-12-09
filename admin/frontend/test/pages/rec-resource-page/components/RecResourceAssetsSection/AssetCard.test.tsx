import { AssetCard } from '@/pages/rec-resource-page/components/RecResourceAssetsSection/AssetCard';
import type {
  Asset,
  AssetCode,
  AssetRepair,
} from '@/pages/rec-resource-page/components/RecResourceAssetsSection/types';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/services/hooks/recreation-resource-admin/useUpdateRepair', () => ({
  useUpdateRepair: vi.fn().mockReturnValue({ mutate: vi.fn() }),
}));

vi.mock(
  '@/services/hooks/recreation-resource-admin/useCreateAssetRepair',
  () => ({
    useCreateAssetRepair: vi
      .fn()
      .mockReturnValue({ mutate: vi.fn(), isPending: false }),
  }),
);

const buildAsset = (overrides: Partial<Asset> = {}): Asset => ({
  asset_id: 1,
  parent_id: null,
  rec_resource_id: 'REC123',
  asset_code: 1,
  asset_name: 'Main bridge',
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
  recreation_asset_repair: null,
  ...overrides,
});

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

describe('AssetCard', () => {
  it('renders the asset name', () => {
    render(
      <AssetCard
        asset={buildAsset({ asset_name: 'Main bridge' })}
        repairCodes={[]}
        campsites={[]}
      />,
    );

    expect(screen.getByText('Main bridge')).toBeInTheDocument();
  });

  it('shows outstanding repairs badge beside the asset name', () => {
    render(
      <AssetCard
        asset={buildAsset({
          recreation_asset_repair: [
            buildRepair({ repair_id: 1, repair_completed_date: null }),
            buildRepair({ repair_id: 2, repair_completed_date: null }),
            buildRepair({ repair_id: 3, repair_completed_date: '2024-04-01' }),
          ],
        })}
        repairCodes={[]}
        campsites={[]}
      />,
    );

    expect(screen.getByText('2 repairs')).toBeInTheDocument();
  });

  it('does not show outstanding repairs count when all repairs are completed', () => {
    render(
      <AssetCard
        asset={buildAsset({
          recreation_asset_repair: [
            buildRepair({ repair_completed_date: '2024-04-01' }),
          ],
        })}
        repairCodes={[]}
        campsites={[]}
      />,
    );

    expect(screen.queryByText(/\d+ repairs?/)).not.toBeInTheDocument();
  });

  it('renders all fields, in order, when populated', () => {
    render(
      <AssetCard
        asset={buildAsset({
          asset_area: 50,
          asset_length: 10,
          asset_width: 5,
          actual_value: 900,
          latitude: 49.1,
          longitude: -123.1,
          recreation_asset_repair: [
            buildRepair({
              repair_id: 1,
              actual_repair_cost: 100,
              estimated_repair_cost: 50,
              repair_completed_date: null,
            }),
            buildRepair({
              repair_id: 2,
              actual_repair_cost: 200,
              estimated_repair_cost: 999,
              repair_completed_date: '2024-01-15',
            }),
          ],
        })}
        repairCodes={[]}
        campsites={[]}
      />,
    );

    const labels = screen
      .getAllByText(/:$/)
      .map((el) => el.textContent?.replace(':', ''));
    expect(labels).toEqual([
      'Area',
      'Length',
      'Width',
      'Value',
      'Actual repair cost',
      'Location',
      'Campsite',
    ]);

    expect(screen.getByText('50 m²')).toBeInTheDocument();
    expect(screen.getByText('10 m')).toBeInTheDocument();
    expect(screen.getByText('5 m')).toBeInTheDocument();
    // actual_value takes precedence over default_value
    expect(screen.getByText('$900')).toBeInTheDocument();
    // actual repair cost sums actual_repair_cost across all repairs
    expect(screen.getByText('$300')).toBeInTheDocument();
    expect(screen.getByText('49.1,-123.1')).toBeInTheDocument();
  });

  it('falls back to default_value from asset code when actual_value is missing', () => {
    const assetCodes: AssetCode[] = [{ asset_code: 1, default_value: 1000 }];
    render(
      <AssetCard
        asset={buildAsset()}
        assetCodes={assetCodes}
        repairCodes={[]}
        campsites={[]}
      />,
    );

    expect(screen.getByText('$1,000')).toBeInTheDocument();
  });

  it('shows a dash for every field with no value', () => {
    render(<AssetCard asset={buildAsset()} repairCodes={[]} campsites={[]} />);

    expect(screen.getAllByText('-')).toHaveLength(7);
  });

  it('shows a dash for actual repair cost when there are no repairs', () => {
    render(
      <AssetCard
        asset={buildAsset({ recreation_asset_repair: [] })}
        repairCodes={[]}
        campsites={[]}
      />,
    );

    expect(screen.getAllByText('-')).toHaveLength(7);
  });

  it('shows a dash for location when only one of latitude/longitude is set', () => {
    render(
      <AssetCard
        asset={buildAsset({ latitude: 49.1, longitude: null })}
        repairCodes={[]}
        campsites={[]}
      />,
    );

    expect(screen.getByText('Location:')).toBeInTheDocument();
    expect(screen.queryByText(/^49\.1/)).not.toBeInTheDocument();
    expect(screen.getAllByText('-')).toHaveLength(7);
  });

  it('includes actual repair costs even when the repair has no completion date', () => {
    render(
      <AssetCard
        asset={buildAsset({
          recreation_asset_repair: [
            buildRepair({
              actual_repair_cost: 100,
              repair_completed_date: null,
            }),
          ],
        })}
        repairCodes={[]}
        campsites={[]}
      />,
    );

    const repairSpendField = screen
      .getByText('Actual repair cost:')
      .closest('.asset-card__field');
    expect(repairSpendField).toHaveTextContent('$100');
  });

  it('ignores estimated cost when actual repair cost is missing', () => {
    render(
      <AssetCard
        asset={buildAsset({
          recreation_asset_repair: [
            buildRepair({
              actual_repair_cost: null,
              estimated_repair_cost: 25,
              repair_completed_date: '2024-01-15',
            }),
          ],
        })}
        repairCodes={[]}
        campsites={[]}
      />,
    );

    expect(screen.getByText('$0')).toBeInTheDocument();
  });

  it('only shows actual repair cost and location for campsites', () => {
    render(
      <AssetCard
        asset={buildAsset({
          asset_code: 227,
          asset_area: 50,
          asset_length: 10,
          asset_width: 5,
          actual_value: 900,
          latitude: 49.1,
          longitude: -123.1,
          recreation_asset_repair: [
            buildRepair({
              actual_repair_cost: 100,
              repair_completed_date: null,
            }),
          ],
        })}
        repairCodes={[]}
        campsites={[]}
      />,
    );

    const labels = screen
      .getAllByText(/:$/)
      .map((el) => el.textContent?.replace(':', ''));
    expect(labels).toEqual(['Actual repair cost', 'Location']);

    expect(screen.queryByText('Area:')).not.toBeInTheDocument();
    expect(screen.queryByText('Length:')).not.toBeInTheDocument();
    expect(screen.queryByText('Width:')).not.toBeInTheDocument();
    expect(screen.queryByText('Value:')).not.toBeInTheDocument();
  });

  it('applies an additional className', () => {
    const { container } = render(
      <AssetCard
        asset={buildAsset()}
        repairCodes={[]}
        className="asset-card--campsite"
        campsites={[]}
      />,
    );

    expect(container.querySelector('.asset-card--campsite')).toBeTruthy();
  });

  it('shows repair stations when the asset type is a trail', async () => {
    const user = userEvent.setup();
    render(
      <AssetCard
        asset={buildAsset({
          asset_code: 1,
          recreation_asset_repair: [
            buildRepair({ trail_segment_start: '49.232423,-128.334343' }),
          ],
        })}
        assetCodes={[{ asset_code: 1, description: 'Trail' }]}
        repairCodes={[
          { recreation_remed_repair_code: 'R1', description: 'Paint touch-up' },
        ]}
        campsites={[]}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Show repairs/ }));

    expect(screen.getByText('Start station:')).toBeInTheDocument();
    expect(screen.getByText('49.232423,-128.334343')).toBeInTheDocument();
  });

  it('omits repair stations when the asset type is not a trail', async () => {
    const user = userEvent.setup();
    render(
      <AssetCard
        asset={buildAsset({
          asset_code: 1,
          recreation_asset_repair: [
            buildRepair({ trail_segment_start: '49.232423,-128.334343' }),
          ],
        })}
        assetCodes={[{ asset_code: 1, description: 'Bridge' }]}
        repairCodes={[
          { recreation_remed_repair_code: 'R1', description: 'Paint touch-up' },
        ]}
        campsites={[]}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Show repairs/ }));

    expect(screen.queryByText('Start station:')).not.toBeInTheDocument();
  });

  it('passes repairs and repair codes through to AssetCardRepairs', () => {
    render(
      <AssetCard
        asset={buildAsset({
          recreation_asset_repair: [buildRepair()],
        })}
        repairCodes={[
          { recreation_remed_repair_code: 'R1', description: 'Paint touch-up' },
        ]}
        campsites={[]}
      />,
    );

    expect(
      screen.getByRole('button', { name: /Show repairs/ }),
    ).toBeInTheDocument();
  });
});

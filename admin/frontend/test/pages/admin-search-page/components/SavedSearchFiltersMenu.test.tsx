import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_ADMIN_SEARCH_STATE } from '@/pages/search/constants';
import { SavedSearchFiltersMenu } from '@/pages/search/components/SavedSearchFiltersMenu';
import type { SavedAdminSearchFilter } from '@/pages/search/savedSearchFiltersApi';

const mockUseSavedSearchFilters = vi.hoisted(() => vi.fn());

vi.mock('@/pages/search/hooks/useSavedSearchFilters', () => ({
  useSavedSearchFilters: mockUseSavedSearchFilters,
}));

const defaultFilter: SavedAdminSearchFilter = {
  id: 'saved-default',
  name: 'My default',
  filters: {
    type: ['SIT'],
    district: [],
    activities: [],
    access: [],
    closestCommunity: ['KAMLOOPS'],
    visibleOnWebsite: undefined,
    establishment_date_from: undefined,
    establishment_date_to: undefined,
    established: undefined,
    publicAccessStatus: [],
    recStatus: [],
  },
  columns: ['rec_resource_id', 'name'],
  sort: 'name:desc',
  is_default: true,
  last_used_at: null,
  updated_at: '2026-12-17T00:00:00.000Z',
};

const readyState = {
  filters: [defaultFilter],
  isLoading: false,
  isReady: true,
  isAuthenticated: true,
  userIdir: 'ayesha',
  error: null,
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  markUsed: vi.fn(),
  isSaving: false,
};

const props = {
  filters: {
    type: [],
    district: [],
    activities: [],
    access: [],
    closestCommunity: [],
    visibleOnWebsite: undefined,
    establishment_date_from: undefined,
    establishment_date_to: undefined,
    established: undefined,
    publicAccessStatus: [],
    recStatus: [],
  },
  columns: ['rec_resource_id'] as ['rec_resource_id'],
  sort: DEFAULT_ADMIN_SEARCH_STATE.sort,
  onApply: vi.fn(),
};

describe('SavedSearchFiltersMenu default restoration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState({}, '', '/');
    mockUseSavedSearchFilters.mockReturnValue(readyState);
  });

  it('applies the signed-in user’s default when opening search without URL search parameters', async () => {
    render(<SavedSearchFiltersMenu {...props} />);

    await waitFor(() =>
      expect(props.onApply).toHaveBeenCalledWith(defaultFilter),
    );
    expect(props.onApply).toHaveBeenCalledTimes(1);
    expect(readyState.markUsed).toHaveBeenCalledWith(defaultFilter.id);
  });

  it('does not replace search state explicitly provided in the URL', () => {
    window.history.replaceState({}, '', '/?type=SIT');

    render(<SavedSearchFiltersMenu {...props} />);

    expect(props.onApply).not.toHaveBeenCalled();
  });

  it('waits for the saved filters request to finish successfully', async () => {
    mockUseSavedSearchFilters.mockReturnValue({
      ...readyState,
      isReady: false,
    });
    const view = render(<SavedSearchFiltersMenu {...props} />);

    expect(props.onApply).not.toHaveBeenCalled();
    mockUseSavedSearchFilters.mockReturnValue(readyState);
    view.rerender(<SavedSearchFiltersMenu {...props} />);

    await waitFor(() =>
      expect(props.onApply).toHaveBeenCalledWith(defaultFilter),
    );
  });

  it('updates the selected saved filter in place instead of creating another', async () => {
    const user = userEvent.setup();
    const view = render(<SavedSearchFiltersMenu {...props} />);

    await user.click(screen.getByRole('button', { name: /saved filters/i }));
    await user.click(screen.getByRole('button', { name: 'Edit My default' }));
    expect(props.onApply).toHaveBeenCalledWith(defaultFilter);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const changedProps = {
      ...props,
      filters: { ...props.filters, type: ['RTR'] },
    };
    view.rerender(<SavedSearchFiltersMenu {...changedProps} />);
    await user.click(screen.getByRole('button', { name: 'Update My default' }));

    await waitFor(() =>
      expect(readyState.update).toHaveBeenCalledWith({
        id: defaultFilter.id,
        filter: expect.objectContaining({
          filters: expect.objectContaining({ type: ['RTR'] }),
        }),
      }),
    );
    expect(readyState.create).not.toHaveBeenCalled();
  });

  it('creates a separate copy only when Save as New is selected', async () => {
    const user = userEvent.setup();
    render(<SavedSearchFiltersMenu {...props} />);

    await user.click(screen.getByRole('button', { name: /saved filters/i }));
    await user.click(screen.getByRole('button', { name: 'Edit My default' }));
    await user.click(screen.getByRole('button', { name: 'Save as New' }));

    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByText('Save current search as a new filter'),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Filter name')).toHaveValue(
      'My default copy',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Save filter' }),
    );

    await waitFor(() => expect(readyState.create).toHaveBeenCalled());
    expect(readyState.update).not.toHaveBeenCalled();
  });

  it('asks for confirmation in the application modal before deleting a filter', async () => {
    const user = userEvent.setup();
    render(<SavedSearchFiltersMenu {...props} />);

    await user.click(screen.getByRole('button', { name: /saved filters/i }));
    await user.click(screen.getByRole('button', { name: 'Delete My default' }));

    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByText('Delete saved filter?'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Are you sure you want to delete “My default”/),
    ).toBeInTheDocument();
    expect(readyState.remove).not.toHaveBeenCalled();

    await user.click(
      within(dialog).getByRole('button', { name: 'Delete filter' }),
    );

    await waitFor(() =>
      expect(readyState.remove).toHaveBeenCalledWith(defaultFilter.id),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not delete a filter when confirmation is cancelled', async () => {
    const user = userEvent.setup();
    render(<SavedSearchFiltersMenu {...props} />);

    await user.click(screen.getByRole('button', { name: /saved filters/i }));
    await user.click(screen.getByRole('button', { name: 'Delete My default' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Cancel',
      }),
    );

    expect(readyState.remove).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

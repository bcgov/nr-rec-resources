import type { EditableAdminSearchFilters } from '@/pages/search/constants';
import type {
  AdminSearchColumnId,
  AdminSearchSort,
} from '@/pages/search/types';
import type { AuthService } from '@/services/auth';

export interface SavedAdminSearchFilter {
  id: string;
  name: string;
  filters: EditableAdminSearchFilters;
  columns: AdminSearchColumnId[];
  sort: AdminSearchSort;
  is_default: boolean;
  last_used_at: string | null;
  updated_at: string;
}

export type SavedAdminSearchFilterInput = Pick<
  SavedAdminSearchFilter,
  'name' | 'filters' | 'columns' | 'sort' | 'is_default'
>;

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/api$/, '') || '';
const SAVED_FILTERS_URL = `${API_BASE_URL}/api/v1/saved-search-filters`;

async function request<T>(
  authService: AuthService,
  path = '',
  init: RequestInit = {},
): Promise<T> {
  const token = await authService.getToken();
  const response = await fetch(`${SAVED_FILTERS_URL}${path}`, {
    ...init,
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(
      message || `Saved filters request failed (${response.status})`,
    );
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const savedSearchFiltersApi = {
  list: (authService: AuthService) =>
    request<SavedAdminSearchFilter[]>(authService),
  create: (authService: AuthService, filter: SavedAdminSearchFilterInput) =>
    request<SavedAdminSearchFilter>(authService, '', {
      method: 'POST',
      body: JSON.stringify(filter),
    }),
  update: (
    authService: AuthService,
    id: string,
    filter: Partial<SavedAdminSearchFilterInput>,
  ) =>
    request<SavedAdminSearchFilter>(authService, `/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(filter),
    }),
  remove: (authService: AuthService, id: string) =>
    request<SavedAdminSearchFilter>(authService, `/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  markUsed: (authService: AuthService, id: string) =>
    request<SavedAdminSearchFilter>(
      authService,
      `/${encodeURIComponent(id)}/use`,
      { method: 'POST' },
    ),
};

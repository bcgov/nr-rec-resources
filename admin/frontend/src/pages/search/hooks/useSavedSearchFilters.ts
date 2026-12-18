import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthContext } from '@/contexts/AuthContext';
import {
  savedSearchFiltersApi,
  type SavedAdminSearchFilterInput,
} from '@/pages/search/savedSearchFiltersApi';

const SAVED_SEARCH_FILTERS_QUERY_KEY = ['saved-search-filters'];

export function useSavedSearchFilters() {
  const { authService, isAuthenticated, user } = useAuthContext();
  const userIdir = user?.idir_username?.trim().toLowerCase();
  const queryClient = useQueryClient();
  const queryKey = [...SAVED_SEARCH_FILTERS_QUERY_KEY, userIdir];
  const query = useQuery({
    queryKey,
    queryFn: () => savedSearchFiltersApi.list(authService),
    enabled: isAuthenticated && Boolean(userIdir),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey });

  const create = useMutation({
    mutationFn: (filter: SavedAdminSearchFilterInput) =>
      savedSearchFiltersApi.create(authService, filter),
    onSuccess: refresh,
  });
  const update = useMutation({
    mutationFn: ({
      id,
      filter,
    }: {
      id: string;
      filter: Partial<SavedAdminSearchFilterInput>;
    }) => savedSearchFiltersApi.update(authService, id, filter),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => savedSearchFiltersApi.remove(authService, id),
    onSuccess: refresh,
  });
  const markUsed = useMutation({
    mutationFn: (id: string) => savedSearchFiltersApi.markUsed(authService, id),
    onSuccess: refresh,
  });

  return {
    filters: query.data ?? [],
    isLoading: query.isLoading,
    isReady: query.isSuccess && query.isFetchedAfterMount,
    error: query.error,
    userIdir,
    isAuthenticated,
    create: create.mutateAsync,
    update: update.mutateAsync,
    remove: remove.mutateAsync,
    markUsed: markUsed.mutateAsync,
    isSaving: create.isPending || update.isPending,
    isDeleting: remove.isPending,
  };
}

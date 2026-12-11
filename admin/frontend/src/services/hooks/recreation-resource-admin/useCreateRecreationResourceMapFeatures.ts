import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  RecreationResourceGeospatialDto,
  RecreationResourcesApi,
} from '@/services';
import { useRecreationResourceAdminApiClient } from '@/services/hooks/recreation-resource-admin/useRecreationResourceAdminApiClient';
import { RECREATION_RESOURCE_QUERY_KEYS } from './queryKeys';

export interface CreateRecreationResourceMapFeaturesRequest {
  recResourceId: string;
  recResourceName?: string;
  features: Array<{
    geometry: Record<string, unknown>;
    sectionId?: string;
    properties?: Record<string, unknown>;
  }>;
  recreationTypeCode?: string;
  naturalResourceDistrictCode?: string;
  recreationDistrictCode?: string;
  submittedBy?: string;
}

export function useCreateRecreationResourceMapFeatures() {
  const api = useRecreationResourceAdminApiClient() as RecreationResourcesApi;
  const queryClient = useQueryClient();

  return useMutation<
    RecreationResourceGeospatialDto,
    Error,
    CreateRecreationResourceMapFeaturesRequest
  >({
    mutationFn: async ({
      recResourceId,
      recResourceName,
      features,
      recreationTypeCode,
      naturalResourceDistrictCode,
      recreationDistrictCode,
      submittedBy,
    }) =>
      (() => {
        const requestParameters: any = {
          recResourceId,
          createRecreationMapFeaturesDto: {
            features: features.map((feature) => ({
              geometry: feature.geometry,
              section_id: feature.sectionId,
              properties: feature.properties,
            })),
            recreation_type_code: recreationTypeCode,
            rec_resource_name: recResourceName,
            natural_resource_district_code: naturalResourceDistrictCode,
            recreation_district_code: recreationDistrictCode,
            submitted_by: submittedBy,
          },
        };

        return api.createRecreationResourceMapFeatures(requestParameters);
      })(),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: RECREATION_RESOURCE_QUERY_KEYS.geospatial(
          variables.recResourceId,
        ),
      });
      void queryClient.invalidateQueries({
        queryKey: RECREATION_RESOURCE_QUERY_KEYS.spatialSubmissions(
          variables.recResourceId,
        ),
      });
      void queryClient.invalidateQueries({
        queryKey: RECREATION_RESOURCE_QUERY_KEYS.detail(
          variables.recResourceId,
        ),
      });
      // We just claimed this ID, so drop the cached suggestion before the next create flow.
      void queryClient.invalidateQueries({
        queryKey: RECREATION_RESOURCE_QUERY_KEYS.nextRecResourceId(),
      });
    },
  });
}

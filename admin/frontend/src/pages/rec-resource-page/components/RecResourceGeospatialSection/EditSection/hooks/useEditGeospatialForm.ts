import { useRecResourceNavigate } from '@/pages/rec-resource-page/hooks/useRecResourceNavigate';
import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { RecreationResourceGeospatialDto } from '@/services/recreation-resource-admin';
import useUpdateRecreationResourceGeospatial from '@/services/hooks/recreation-resource-admin/useUpdateRecreationResourceGeospatial';
import {
  createEditResourceGeospatialSchema,
  EditResourceGeospatialFormData,
} from '@/pages/rec-resource-page/components/RecResourceGeospatialSection/EditSection/schemas/editResourceGeospatial';
import { ROUTE_PATHS } from '@/constants/routes';
import { handleApiError } from '@/services/utils/errorHandler';
import {
  addErrorNotification,
  addSuccessNotification,
} from '@/store/notificationStore';
import { validateUtmAgainstSpatialFeatures } from '@/pages/rec-resource-page/components/RecResourceGeospatialSection/EditSection/utils/validateUtmAgainstSpatialFeatures';

const UTM_SPATIAL_ERROR_MESSAGE =
  'The UTM coordinates must be within 10 m of the linear trail or inside the polygon for this recreation resource. Please verify the UTM values and try again.';

/**
 * Hook encapsulating form state and submission for the RecResource geospatial edit form.
 *
 * @param geospatialData - current geospatial DTO used to seed default values
 * @param recResourceId - id of the recreation resource to update
 */
export const useEditGeospatialForm = (
  geospatialData?: RecreationResourceGeospatialDto,
  recResourceId?: string,
) => {
  const navigate = useRecResourceNavigate();
  const updateGeospatial = useUpdateRecreationResourceGeospatial();

  type GeospatialEditUpdateDto = {
    newFeatures: [];
    amendedFeatures: [];
    retiredFeatures: [];
    utm_zone?: number;
    utm_easting?: number;
    utm_northing?: number;
    right_of_way_m?: number;
  };

  const defaultValues = useMemo<EditResourceGeospatialFormData>(() => {
    const source: Partial<RecreationResourceGeospatialDto> =
      geospatialData ?? {};

    return {
      utm_zone: source.utm_zone,
      utm_easting: source.utm_easting,
      utm_northing: source.utm_northing,
      right_of_way_m: source.right_of_way_m,
    } as EditResourceGeospatialFormData;
  }, [geospatialData]);

  const schema = useMemo(() => createEditResourceGeospatialSchema(), []);

  const form = useForm<EditResourceGeospatialFormData>({
    resolver: zodResolver(schema),
    defaultValues,
    mode: 'onSubmit',
    reValidateMode: 'onSubmit',
  });

  const {
    handleSubmit,
    control,
    formState: { isDirty, errors, isSubmitting },
    reset,
    setError,
    clearErrors,
  } = form;

  // Keep form in sync when geospatialData arrives (e.g. after initial render)
  useEffect(() => {
    reset(defaultValues);
  }, [defaultValues, reset]);

  const onSubmit = async (
    data: EditResourceGeospatialFormData,
  ): Promise<RecreationResourceGeospatialDto | undefined> => {
    if (!recResourceId) {
      console.error('Missing rec_resource_id; cannot submit geospatial update');
      return undefined;
    }

    const toNumberOrUndefined = (n?: number) =>
      typeof n === 'number' && !Number.isNaN(n) ? n : undefined;

    const zone = toNumberOrUndefined(data.utm_zone);
    const easting = toNumberOrUndefined(data.utm_easting);
    const northing = toNumberOrUndefined(data.utm_northing);
    const rightOfWay = toNumberOrUndefined(data.right_of_way_m);

    const finalZone = zone ?? geospatialData?.utm_zone ?? undefined;
    const finalEasting = easting ?? geospatialData?.utm_easting ?? undefined;
    const finalNorthing = northing ?? geospatialData?.utm_northing ?? undefined;

    // ── Front-end spatial validation ─────────────────────────────────────────
    if (
      finalZone !== undefined &&
      finalEasting !== undefined &&
      finalNorthing !== undefined
    ) {
      const isValid = validateUtmAgainstSpatialFeatures(
        finalZone,
        finalEasting,
        finalNorthing,
        geospatialData?.spatial_feature_geometry,
      );

      if (!isValid) {
        setError('root', {
          type: 'utm_spatial',
          message: UTM_SPATIAL_ERROR_MESSAGE,
        });
        return undefined;
      }
    }

    clearErrors('root');

    const dto: GeospatialEditUpdateDto = {
      newFeatures: [],
      amendedFeatures: [],
      retiredFeatures: [],
      ...(zone !== undefined ? { utm_zone: zone } : {}),
      ...(easting !== undefined ? { utm_easting: easting } : {}),
      ...(northing !== undefined ? { utm_northing: northing } : {}),
      ...(rightOfWay !== undefined ? { right_of_way_m: rightOfWay } : {}),
    };

    try {
      const returned = await updateGeospatial.mutateAsync({
        recResourceId,
        updateRecreationResourceGeospatialDto: dto as any,
      });

      addSuccessNotification('Geospatial data updated successfully.');

      navigate({
        to: ROUTE_PATHS.REC_RESOURCE_GEOSPATIAL,
        params: { id: recResourceId },
      });

      return returned;
    } catch (err) {
      const { message } = await handleApiError(err);
      addErrorNotification(
        `Failed to update geospatial data: ${message}. Please try again.`,
      );
      console.error('Failed to update geospatial data', err);
      throw err;
    }
  };

  return {
    handleSubmit,
    control,
    errors,
    isDirty,
    isSubmitting,
    onSubmit,
    reset,
  } as const;
};

export default useEditGeospatialForm;

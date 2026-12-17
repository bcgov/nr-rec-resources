import { useRecResourceNavigate } from '@/pages/rec-resource-page/hooks/useRecResourceNavigate';
import { ROUTE_PATHS } from '@/constants/routes';
import {
  RecreationResourceDetailUIModel,
  RecreationResourceOptionUIModel,
  UpdateRecreationResourceDto,
  useUpdateRecreationResource,
} from '@/services';
import { handleApiError } from '@/services/utils/errorHandler';
import {
  addErrorNotification,
  addSuccessNotification,
} from '@/store/notificationStore';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { EditResourceFormData, createEditResourceSchema } from '../schemas';
import {
  buildAccessOptionValue,
  parseAccessOptionValue,
} from '../utils/accessOptionValue';

/**
 * Custom hook for managing edit resource form logic
 * Handles form state, validation, submission, and complex interactions
 * @param recResource - The recreation resource data
 * @param districtOptions - Array of district options for validation
 */
export const useEditResourceForm = (
  recResource: RecreationResourceDetailUIModel,
  districtOptions: RecreationResourceOptionUIModel[] = [],
) => {
  const navigate = useRecResourceNavigate();
  const updateMutation = useUpdateRecreationResource();

  // Create schema with district options for validation
  const editResourceSchema = useMemo(
    () => createEditResourceSchema(districtOptions),
    [districtOptions],
  );

  // Get default values from resource data
  const defaultValues: EditResourceFormData = useMemo(() => {
    const selectedAccessOptions: string[] = [];

    if (recResource.access_codes && Array.isArray(recResource.access_codes)) {
      recResource.access_codes.forEach((accessCode) => {
        accessCode.sub_access_codes?.forEach((subAccessCode) => {
          selectedAccessOptions.push(
            buildAccessOptionValue(accessCode.code, subAccessCode.code),
          );
        });
      });
    }

    return {
      maintenance_standard_code: recResource.maintenance_standard_code || '',
      control_access_code: recResource.control_access_code || null,
      risk_rating_code: recResource.risk_rating_code || null,
      project_established_date: recResource.project_established_date
        ? new Date(recResource.project_established_date)
            .toISOString()
            .split('T')[0]
        : null,
      selected_access_options: selectedAccessOptions,
      status_code: recResource.recreation_status_code?.toString() || '',
      district_code: recResource.recreation_district?.district_code || null,
      display_on_public_site: recResource.display_on_public_site ?? false,
      closest_community: recResource.closest_community || null,
      site_description: recResource.description || '',
      driving_directions: recResource.driving_directions || '',
      name: recResource.name || '',
      recreation_user_days_code:
        recResource.recreation_user_days_code?.recreation_user_days_code ||
        null,
    };
  }, [recResource]);

  // React Hook Form setup
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<EditResourceFormData>({
    resolver: zodResolver(editResourceSchema) as Resolver<EditResourceFormData>,
    defaultValues,
    mode: 'onSubmit', // Validate on every change for real-time feedback
    reValidateMode: 'onChange', // Re-validate on change to clear errors when fixed
  });

  // Watch form values
  const selectedAccessOptions =
    useWatch({ control, name: 'selected_access_options' }) || [];

  const onSubmit = async (data: EditResourceFormData) => {
    // Build access codes structure from the selected option values
    const accessCodesMap: Record<
      string,
      {
        access_code: string;
        sub_access_codes: Array<string>;
      }
    > = {};

    data.selected_access_options.forEach((optionValue) => {
      const { accessCode, subAccessCode } = parseAccessOptionValue(optionValue);

      if (!accessCode || !subAccessCode) {
        return;
      }

      // Initialize parent access code if not exists
      if (!accessCodesMap[accessCode]) {
        accessCodesMap[accessCode] = {
          access_code: accessCode,
          sub_access_codes: [],
        };
      }

      // Add the sub-access code
      accessCodesMap[accessCode].sub_access_codes.push(subAccessCode);
    });

    // Prepare update data with proper type conversion
    const updateData: UpdateRecreationResourceDto = {
      maintenance_standard_code: data.maintenance_standard_code || undefined,
      control_access_code: data.control_access_code ?? null,
      risk_rating_code: data.risk_rating_code ?? null,
      project_established_date: data.project_established_date || null,
      status_code: data.status_code ? Number(data.status_code) : undefined,
      access_codes: Object.values(accessCodesMap),
      district_code: data.district_code || null,
      display_on_public_site: data.display_on_public_site,
      closest_community: data.closest_community?.trim() ?? null,
      site_description: data.site_description?.trim() ?? null,
      driving_directions: data.driving_directions?.trim() ?? null,
      name: data.name?.trim() ?? null,
      recreation_user_days_code: data.recreation_user_days_code ?? null,
    };

    // Submit the update using mutateAsync for cleaner async handling
    try {
      await updateMutation.mutateAsync({
        recResourceId: recResource.rec_resource_id.toString(),
        updateRecreationResourceDto: updateData,
      });

      addSuccessNotification('Recreation resource updated successfully.');
      navigate({
        to: ROUTE_PATHS.REC_RESOURCE_OVERVIEW,
        params: { id: recResource.rec_resource_id.toString() },
      });
    } catch (error) {
      const { message } = await handleApiError(error);
      addErrorNotification(
        `Failed to update recreation resource: ${message}. Please try again.`,
      );
    }
  };

  return {
    control,
    register,
    handleSubmit,
    errors,
    isDirty,
    selectedAccessOptions,
    updateMutation,
    onSubmit,
  };
};

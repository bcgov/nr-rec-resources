import { useRecResourceNavigate } from '@/pages/rec-resource-page/hooks/useRecResourceNavigate';
import { ROUTE_PATHS } from '@/constants/routes';
import { HelpIcon } from '@/components';
import { EditableGuard } from '@/components/auth';
import {
  CONTROLLED_ACCESS_TYPE_HELP_TEXT,
  MAINTENANCE_TYPE_HELP_TEXT,
  RISK_RATING_HELP_TEXT,
} from '@/utils/helpText';
import { RecreationResourceDetailUIModel } from '@/services';
import { Button, Col, Row, Stack } from 'react-bootstrap';
import { RecResourceEstablishmentOrderSection } from '../RecResourceEstablishmentOrderSection';
import { RecResourceLocationSection } from '../RecResourceLocationSection';
import { RecreationResourceAccessRow, VisibleOnPublicSite } from './components';
import { FieldItem } from '../shared/FieldItem';
import { useState } from 'react';
import { RecResourceArchiveModal } from './RecResourceArchiveModal';
import { useAuthorizations } from '@/hooks/useAuthorizations';

// "Name (CODE)", or just the name if there's no code
const withCode = (name?: string | null, code?: string | null) =>
  name && code?.trim() ? `${name} (${code.trim()})` : name;

type RecResourceOverviewSectionProps = {
  recResource: RecreationResourceDetailUIModel;
};

export const RecResourceOverviewSection = (
  props: RecResourceOverviewSectionProps,
) => {
  const navigate = useRecResourceNavigate();
  const { recResource } = props;
  const { isSuperAdmin, canEdit } = useAuthorizations();
  const [isArchiveModalOpen, setIsArchiveModalOpen] = useState(false);
  const isArchived = recResource.rec_status_code === 'AR';

  const overviewItems = [
    {
      key: 'closest-community',
      label: 'Closest community',
      value: recResource.closest_community,
    },
    {
      key: 'recreation-district',
      label: 'Recreation district',
      value: withCode(
        recResource.recreation_district_description,
        recResource.recreation_district?.district_code,
      ),
    },
    {
      key: 'natural_resource_org',
      label: 'Natural resource district',
      value: withCode(
        recResource.natural_resource_org_unit_name,
        recResource.natural_resource_org_unit_code,
      ),
    },

    {
      key: 'maintenance-type',
      label: (
        <>
          Maintenance type{' '}
          <HelpIcon
            id="maintenance-type-help"
            text={MAINTENANCE_TYPE_HELP_TEXT}
          />
        </>
      ),
      value: recResource.maintenance_standard_description,
    },
    {
      key: 'project-established-date',
      label: 'Project established date',
      value: recResource.project_established_date_readable_utc,
    },
    {
      key: 'controlled-access-type',
      label: (
        <>
          Controlled access type{' '}
          <HelpIcon
            id="controlled-access-type-help"
            text={CONTROLLED_ACCESS_TYPE_HELP_TEXT}
          />
        </>
      ),
      value: recResource.control_access_code_description,
    },
    {
      key: 'risk-rating',
      label: (
        <>
          Risk rating{' '}
          <HelpIcon id="risk-rating-help" text={RISK_RATING_HELP_TEXT} />
        </>
      ),
      value: recResource.risk_rating_description,
    },
    {
      key: 'recreation-user-days-code',
      label: 'User Days',
      value: recResource.recreation_user_days_code?.description ?? '',
    },
    {
      key: 'licensee',
      label: 'Licensee',
      value: recResource.licensee,
    },
  ];

  return (
    <Stack direction="vertical" gap={4}>
      <div className="d-flex justify-content-between align-items-center">
        <h2>Overview</h2>
        <Stack direction="horizontal" gap={2}>
          {canEdit && (
            <EditableGuard isArchived={isArchived}>
              <Button
                variant="outline-primary"
                onClick={() =>
                  navigate({
                    to: ROUTE_PATHS.REC_RESOURCE_OVERVIEW_EDIT.replace(
                      '$id',
                      recResource.rec_resource_id,
                    ),
                  })
                }
              >
                Edit
              </Button>
            </EditableGuard>
          )}
          {isSuperAdmin && !isArchived && (
            <Button
              variant="outline-primary"
              onClick={() => setIsArchiveModalOpen(true)}
            >
              Archive
            </Button>
          )}
          {isSuperAdmin && isArchived && (
            <Button
              variant="outline-primary"
              onClick={() =>
                navigate({
                  to: ROUTE_PATHS.REC_RESOURCE_GEOSPATIAL.replace(
                    '$id',
                    recResource.rec_resource_id,
                  ),
                  hash: 'spatial-submissions',
                })
              }
            >
              Unarchive
            </Button>
          )}
        </Stack>
      </div>

      <Row>
        <Col xs={12}>
          <VisibleOnPublicSite
            value={recResource.display_on_public_site ?? false}
          />
        </Col>
      </Row>

      <Row className="gy-3">
        {overviewItems.map((item) => (
          <Col key={item.key} xs={12} md={6} lg={4}>
            <FieldItem label={item.label} value={item.value} />
          </Col>
        ))}
      </Row>

      <Row>
        <Col xs={12}>
          <FieldItem
            label="Access type"
            value={<RecreationResourceAccessRow recResource={recResource} />}
          />
        </Col>
      </Row>

      <Row>
        <Col xs={12}>
          <FieldItem
            label="Description"
            value={recResource.description}
            isHtml
          />
        </Col>
      </Row>

      <Row>
        <Col xs={12}>
          <FieldItem
            label="Driving directions"
            value={recResource.driving_directions}
            isHtml
          />
        </Col>
      </Row>

      <RecResourceEstablishmentOrderSection
        recResourceId={recResource.rec_resource_id}
        isArchived={isArchived}
      />

      {recResource && <RecResourceLocationSection recResource={recResource} />}
      <RecResourceArchiveModal
        show={isArchiveModalOpen}
        recResourceId={recResource.rec_resource_id}
        resourceName={recResource.name}
        onCancel={() => setIsArchiveModalOpen(false)}
      />
    </Stack>
  );
};

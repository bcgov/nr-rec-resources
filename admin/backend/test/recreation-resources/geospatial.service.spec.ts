import { GeospatialService } from '@/recreation-resources/geospatial/geospatial.service';
import { PrismaService } from '@/prisma.service';
import { SncscStatusRequestService } from '@/sncsc/sncsc-status-request.service';
import { ExhibitAService } from '@/exhibit-a/exhibit-a.service';
import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('GeospatialService', () => {
  let service: GeospatialService;
  let prisma: {
    $transaction: ReturnType<typeof vi.fn>;
  };

  const buildTx = () => ({
    $executeRawUnsafe: vi.fn().mockResolvedValue(1),
    $queryRaw: vi.fn().mockResolvedValue([{ rmf_skey: 10 }]),
    recreation_resource: {
      update: vi.fn().mockResolvedValue({ rec_resource_id: 'REC0001' }),
    },
    recreation_spatial_submission: {
      findFirst: vi
        .fn()
        .mockResolvedValue({ application_guid: 'baseline-guid' }),
      update: vi.fn().mockResolvedValue({}),
    },
  });

  beforeEach(() => {
    prisma = {
      $transaction: vi.fn(),
    };

    const sncsc = {
      createStatusRequest: vi.fn(),
    };

    const exhibitA = {
      autoGenerateForApplicationGuid: vi.fn().mockResolvedValue(undefined),
    };

    service = new GeospatialService(
      prisma as unknown as PrismaService,
      sncsc as unknown as SncscStatusRequestService,
      exhibitA as unknown as ExhibitAService,
    );
  });

  it('allows uploads where new and retired geometries are identical', async () => {
    const tx = buildTx();
    prisma.$transaction.mockImplementation(async (callback: any) =>
      callback(tx),
    );

    vi.spyOn(service as any, 'getNextRmfSkey').mockResolvedValue(100);
    vi.spyOn(service as any, 'getNextSubmissionAmendmentId').mockResolvedValue(
      5,
    );
    vi.spyOn(
      service as any,
      'resolveCurrentMapFeatureForEntry',
    ).mockResolvedValue({
      rmf_skey: 10,
      amendment_id: 0,
    });
    vi.spyOn(service as any, 'insertMapFeatureAndGeometry')
      .mockResolvedValueOnce({
        rmfSkey: 100,
        amendmentId: 5,
        mapFeatureGuid: 'map-guid-1',
        featureRecordGuid: 'feature-guid-1',
      })
      .mockResolvedValueOnce({
        rmfSkey: 101,
        amendmentId: 5,
        mapFeatureGuid: 'map-guid-2',
        featureRecordGuid: 'feature-guid-2',
      });

    const createSubmissionSpy = vi
      .spyOn(service as any, 'createSpatialSubmission')
      .mockResolvedValue({
        application_guid: 'app-guid-1',
        submission_id: '1234567',
        tenure_id: 'REC0001',
        org_unit_code: 'ABC',
        status_request_type_code: 'RL',
        purpose_code: 'A',
      });

    vi.spyOn(
      service as any,
      'persistSpatialSubmissionMapFeatures',
    ).mockResolvedValue(undefined);
    const dispatchSpy = vi
      .spyOn(service as any, 'dispatchSncscStatusRequest')
      .mockResolvedValue(undefined);

    const sharedGeometry = {
      type: 'LineString',
      coordinates: [
        [100, 100],
        [200, 200],
      ],
    };

    await expect(
      service.updateMapFeaturesFromValidatedFile('REC0001', {
        newFeatures: [{ section_id: 'A', geometry: sharedGeometry }],
        amendedFeatures: [],
        retiredFeatures: [{ section_id: 'B', geometry: sharedGeometry }],
        submitted_by: 'tester',
      } as any),
    ).resolves.toBeUndefined();

    expect(createSubmissionSpy).toHaveBeenCalledTimes(1);
    expect(dispatchSpy).toHaveBeenCalledTimes(1);
  });

  it('auto-approves retire-only uploads and skips SNCSC dispatch', async () => {
    const tx = buildTx();
    prisma.$transaction.mockImplementation(async (callback: any) =>
      callback(tx),
    );

    vi.spyOn(service as any, 'getNextRmfSkey').mockResolvedValue(200);
    vi.spyOn(service as any, 'getNextSubmissionAmendmentId').mockResolvedValue(
      7,
    );
    vi.spyOn(
      service as any,
      'resolveCurrentMapFeatureForEntry',
    ).mockResolvedValue({
      rmf_skey: 55,
      amendment_id: 0,
    });
    vi.spyOn(service as any, 'insertMapFeatureAndGeometry').mockResolvedValue({
      rmfSkey: 200,
      amendmentId: 7,
      mapFeatureGuid: 'retire-map-guid',
      featureRecordGuid: 'retire-feature-guid',
    });

    vi.spyOn(service as any, 'createSpatialSubmission').mockResolvedValue({
      application_guid: 'app-guid-2',
      submission_id: '7654321',
      tenure_id: 'REC0002',
      org_unit_code: 'DEF',
      status_request_type_code: 'RL',
      purpose_code: 'A',
    });

    vi.spyOn(
      service as any,
      'persistSpatialSubmissionMapFeatures',
    ).mockResolvedValue(undefined);
    const autoApproveSpy = vi
      .spyOn(service as any, 'autoApproveRetireOnlySubmission')
      .mockResolvedValue(undefined);
    const dispatchSpy = vi
      .spyOn(service as any, 'dispatchSncscStatusRequest')
      .mockResolvedValue(undefined);

    await expect(
      service.updateMapFeaturesFromValidatedFile('REC0002', {
        newFeatures: [],
        amendedFeatures: [],
        retiredFeatures: [
          {
            section_id: 'R1',
            geometry: {
              type: 'LineString',
              coordinates: [
                [10, 10],
                [20, 20],
              ],
            },
          },
        ],
        submitted_by: 'retire-user',
      } as any),
    ).resolves.toBeUndefined();

    expect(autoApproveSpy).toHaveBeenCalledTimes(1);
    expect(dispatchSpy).not.toHaveBeenCalled();
  });
});

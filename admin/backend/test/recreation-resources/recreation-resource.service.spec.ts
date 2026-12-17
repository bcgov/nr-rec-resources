import { PrismaService } from '@/prisma.service';
import { AdminSearchQueryDto } from '@/recreation-resources/dtos/admin-search-query.dto';
import { OPEN_STATUS } from '@/recreation-resources/recreation-resource.constants';
import { UpdateRecreationResourceDto } from '@/recreation-resources/dtos/update-recreation-resource.dto';
import { RecreationResourceRepository } from '@/recreation-resources/recreation-resource.repository';
import { RecreationResourceService } from '@/recreation-resources/recreation-resource.service';
import { SncscStatusRequestService } from '@/sncsc/sncsc-status-request.service';
import {
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('RecreationResourceService', () => {
  let service: RecreationResourceService;
  let repo: RecreationResourceRepository;
  let prisma: PrismaService;
  let sncscStatusRequestService: SncscStatusRequestService;

  beforeEach(() => {
    repo = {
      searchResources: vi.fn(),
      findSuggestions: vi.fn(),
      getNextRecResourceId: vi.fn(),
      findSummaryById: vi.fn(),
      findPendingMapFeatureRequests: vi.fn(),
      findMapFeatureRequestsByRecResourceId: vi.fn(),
      hasActiveSncscRequestForRecResourceId: vi.fn(),
    } as unknown as RecreationResourceRepository;
    prisma = {
      recreation_resource: {
        update: vi.fn(),
      },
      $queryRawTyped: vi.fn(),
      recreation_spatial_submission: {
        findUnique: vi.fn(),
      },
      natural_resource_org_unit: {
        findUnique: vi.fn(),
      },
    } as unknown as PrismaService;
    sncscStatusRequestService = {
      fetchAdjudicationReportContent: vi.fn(),
    } as unknown as SncscStatusRequestService;
    service = new RecreationResourceService(
      repo,
      prisma,
      sncscStatusRequestService,
    );
  });

  it('should archive the resource and disable public display', async () => {
    const recResourceId = 'REC123';
    (repo.hasActiveSncscRequestForRecResourceId as any).mockResolvedValue(
      false,
    );
    (prisma.recreation_resource.update as any).mockResolvedValue({
      rec_resource_id: recResourceId,
      rec_status_code: 'AR',
    });

    await service.archive(recResourceId);

    expect(prisma.recreation_resource.update).toHaveBeenCalledTimes(1);
    expect(prisma.recreation_resource.update).toHaveBeenCalledWith({
      where: { rec_resource_id: recResourceId },
      data: {
        rec_status_code: 'AR',
        display_on_public_site: false,
      },
      select: { rec_resource_id: true },
    });
  });

  it('should prevent archiving when resource has active SNCSC requests', async () => {
    (repo.hasActiveSncscRequestForRecResourceId as any).mockResolvedValue(true);

    await expect(service.archive('REC999')).rejects.toThrow(
      BadRequestException,
    );

    expect(repo.hasActiveSncscRequestForRecResourceId).toHaveBeenCalledWith(
      'REC999',
    );
    expect(prisma.recreation_resource.update).not.toHaveBeenCalled();
  });

  it('should return suggestions in correct format', async () => {
    const mockData = [
      {
        name: 'Test Resource',
        rec_resource_id: 'REC123',
        recreation_resource_type: 'RR',
        recreation_resource_type_code: 'RR',
        district_description: 'District',
      },
    ];
    (repo.findSuggestions as any).mockResolvedValue({
      total: 1,
      data: mockData,
    });

    const result = await service.getSuggestions('Test');
    expect(result.total).toBe(1);
    expect(result.suggestions[0]?.name).toBe('Test Resource');
    expect(result.suggestions[0]?.rec_resource_id).toBe('REC123');
  });

  it('should normalize suggestion search term before querying repository', async () => {
    (repo.findSuggestions as any).mockResolvedValue({ total: 0, data: [] });

    await service.getSuggestions('  TeSt Term  ');

    expect(repo.findSuggestions).toHaveBeenCalledWith('test term');
  });

  it('should filter out suggestions missing rec_resource_id', async () => {
    const mockData = [
      {
        name: 'Resource Without ID',
        rec_resource_id: null,
        recreation_resource_type: 'RR',
        recreation_resource_type_code: 'RR',
        district_description: 'District',
      },
    ];
    (repo.findSuggestions as any).mockResolvedValue({
      total: 1,
      data: mockData,
    });

    const result = await service.getSuggestions('Test');
    expect(result.suggestions.length).toBe(0);
  });

  it('should filter out suggestions missing name', async () => {
    const mockData = [
      {
        name: null,
        rec_resource_id: 'REC124',
        recreation_resource_type: 'RR',
        recreation_resource_type_code: 'RR',
        district_description: 'District',
      },
    ];
    (repo.findSuggestions as any).mockResolvedValue({
      total: 1,
      data: mockData,
    });

    const result = await service.getSuggestions('Test');
    expect(result.suggestions.length).toBe(0);
  });

  it('should filter out archived suggestions when includeArchived is false (default)', async () => {
    const mockData = [
      {
        name: 'Active Resource',
        rec_resource_id: 'REC125',
        recreation_resource_type: 'RR',
        recreation_resource_type_code: 'RR',
        district_description: 'District',
        rec_status_code: null,
      },
      {
        name: 'Archived Resource',
        rec_resource_id: 'REC126',
        recreation_resource_type: 'RR',
        recreation_resource_type_code: 'RR',
        district_description: 'District',
        rec_status_code: 'AR',
      },
    ];
    (repo.findSuggestions as any).mockResolvedValue({
      total: 2,
      data: mockData,
    });

    const result = await service.getSuggestions('Test');
    expect(result.total).toBe(1);
    expect(result.suggestions.length).toBe(1);
    expect(result.suggestions[0]?.rec_resource_id).toBe('REC125');
  });

  it('should include archived suggestions when includeArchived is true (super admin)', async () => {
    const mockData = [
      {
        name: 'Active Resource',
        rec_resource_id: 'REC125',
        recreation_resource_type: 'RR',
        recreation_resource_type_code: 'RR',
        district_description: 'District',
        rec_status_code: null,
      },
      {
        name: 'Archived Resource',
        rec_resource_id: 'REC126',
        recreation_resource_type: 'RR',
        recreation_resource_type_code: 'RR',
        district_description: 'District',
        rec_status_code: 'AR',
      },
    ];
    (repo.findSuggestions as any).mockResolvedValue({
      total: 2,
      data: mockData,
    });

    const result = await service.getSuggestions('Test', {
      includeArchived: true,
    });
    expect(result.total).toBe(2);
    expect(result.suggestions.length).toBe(2);
    expect(result.suggestions[0]?.rec_resource_id).toBe('REC125');
    expect(result.suggestions[1]?.rec_resource_id).toBe('REC126');
  });

  it('should return next recreation resource id from repository', async () => {
    (repo.getNextRecResourceId as any).mockResolvedValue('REC000999');

    const result = await service.getNextRecResourceId();

    expect(repo.getNextRecResourceId).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ rec_resource_id: 'REC000999' });
  });

  it('should return pending map feature requests in response shape', async () => {
    (repo.findPendingMapFeatureRequests as any).mockResolvedValue([
      {
        rec_resource_id: 'REC500001',
        name: 'Pending Site',
        district_description: 'Test District',
        recreation_district: 'Test District',
        natural_resource_district: 'Natural Test District',
        recreation_type: 'Recreation Site',
        amend_status_code: 'PND',
        feature_count: 4,
        requested_at: new Date('2026-09-23T21:27:08.826Z'),
        geometry_types: ['Polygon', 'LineString'],
      },
    ]);

    const result = await service.getPendingMapFeatureRequests();

    expect(repo.findPendingMapFeatureRequests).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      data: [
        {
          rec_resource_id: 'REC500001',
          name: 'Pending Site',
          district_description: 'Test District',
          recreation_district: 'Test District',
          natural_resource_district: 'Natural Test District',
          recreation_type: 'Recreation Site',
          amend_status_code: 'PND',
          feature_count: 4,
          requested_at: '2026-09-23T21:27:08.826Z',
          geometry_types: ['Polygon', 'LineString'],
        },
      ],
      total: 1,
    });
  });

  it('should map pending map feature requests with null requested_at', async () => {
    (repo.findPendingMapFeatureRequests as any).mockResolvedValue([
      {
        rec_resource_id: 'REC500002',
        name: 'Pending Trail',
        district_description: 'Test District',
        recreation_district: 'Test District',
        natural_resource_district: 'Natural Test District',
        recreation_type: 'Trail',
        amend_status_code: 'PND',
        feature_count: 1,
        requested_at: null,
        geometry_types: ['LineString'],
      },
    ]);

    const result = await service.getPendingMapFeatureRequests();

    expect(result).toEqual({
      data: [
        {
          rec_resource_id: 'REC500002',
          name: 'Pending Trail',
          district_description: 'Test District',
          recreation_district: 'Test District',
          natural_resource_district: 'Natural Test District',
          recreation_type: 'Trail',
          amend_status_code: 'PND',
          feature_count: 1,
          requested_at: null,
          geometry_types: ['LineString'],
        },
      ],
      total: 1,
    });
  });

  it('should include optional submission and exhibit fields when present', async () => {
    (repo.findPendingMapFeatureRequests as any).mockResolvedValue([
      {
        rec_resource_id: 'REC500003',
        name: 'Pending Area',
        district_description: 'Test District',
        recreation_district: 'Test District',
        natural_resource_district: 'Natural District',
        recreation_type: 'Interpretive Forest',
        amend_status_code: 'PND',
        feature_count: 2,
        requested_at: new Date('2026-09-24T12:00:00.000Z'),
        geometry_types: ['Polygon'],
        submission_id: '7654321',
        application_guid: 'app-guid-123',
        status_request_guid: 'status-guid-123',
        purpose_code: 'A',
        exhibit_a_url: 'https://example.com/exhibit-a.pdf',
      },
    ]);

    const result = await service.getPendingMapFeatureRequests();

    expect(result.data[0]).toMatchObject({
      submission_id: '7654321',
      application_guid: 'app-guid-123',
      status_request_guid: 'status-guid-123',
      purpose_code: 'A',
      exhibit_a_url: 'https://example.com/exhibit-a.pdf',
      adjudication_report:
        '/api/recreation-resources/pending-requests/app-guid-123/adjudication-report',
    });
  });

  it('should not include adjudication_report when exhibit url exists but application guid is null', async () => {
    (repo.findPendingMapFeatureRequests as any).mockResolvedValue([
      {
        rec_resource_id: 'REC500003',
        name: 'Pending Area',
        district_description: 'Test District',
        recreation_district: 'Test District',
        natural_resource_district: 'Natural District',
        recreation_type: 'Interpretive Forest',
        amend_status_code: 'PND',
        feature_count: 2,
        requested_at: new Date('2026-09-24T12:00:00.000Z'),
        geometry_types: ['Polygon'],
        submission_id: '7654321',
        application_guid: null,
        status_request_guid: 'status-guid-123',
        purpose_code: 'A',
        exhibit_a_url: 'https://example.com/exhibit-a.pdf',
      },
    ]);

    const result = await service.getPendingMapFeatureRequests();

    expect(result.data[0]).toHaveProperty('exhibit_a_url');
    expect(result.data[0]).not.toHaveProperty('adjudication_report');
  });

  it('should omit optional pending request identifiers when they are null', async () => {
    (repo.findPendingMapFeatureRequests as any).mockResolvedValue([
      {
        rec_resource_id: 'REC500004',
        name: 'Pending Trail 2',
        district_description: 'Test District',
        recreation_district: 'Test District',
        natural_resource_district: 'Natural District',
        recreation_type: 'Trail',
        amend_status_code: 'PND',
        feature_count: 2,
        requested_at: new Date('2026-09-24T12:00:00.000Z'),
        geometry_types: ['LineString'],
        submission_id: null,
        application_guid: null,
        status_request_guid: null,
        exhibit_a_url: null,
      },
    ]);

    const result = await service.getPendingMapFeatureRequests();

    expect(result.data[0]).not.toHaveProperty('submission_id');
    expect(result.data[0]).not.toHaveProperty('application_guid');
    expect(result.data[0]).not.toHaveProperty('status_request_guid');
    expect(result.data[0]).not.toHaveProperty('purpose_code');
    expect(result.data[0]).not.toHaveProperty('exhibit_a_url');
    expect(result.data[0]).not.toHaveProperty('adjudication_report');
  });

  it('should return map feature requests for a specific recreation resource id', async () => {
    (repo.findMapFeatureRequestsByRecResourceId as any).mockResolvedValue([
      {
        rec_resource_id: 'REC500005',
        name: 'Pending Site 2',
        district_description: 'Test District',
        recreation_district: 'Test District',
        natural_resource_district: 'Natural District',
        recreation_type: 'Trail',
        amend_status_code: 'PND',
        feature_count: 1,
        requested_at: new Date('2026-09-24T12:00:00.000Z'),
        geometry_types: ['LineString'],
      },
    ]);

    const result =
      await service.getMapFeatureRequestsByRecResourceId('REC500005');

    expect(repo.findMapFeatureRequestsByRecResourceId).toHaveBeenCalledWith(
      'REC500005',
    );
    expect(result).toEqual({
      data: [
        {
          rec_resource_id: 'REC500005',
          name: 'Pending Site 2',
          district_description: 'Test District',
          recreation_district: 'Test District',
          natural_resource_district: 'Natural District',
          recreation_type: 'Trail',
          amend_status_code: 'PND',
          feature_count: 1,
          requested_at: '2026-09-24T12:00:00.000Z',
          geometry_types: ['LineString'],
        },
      ],
      total: 1,
    });
  });

  it('should fetch adjudication report content for an application guid', async () => {
    (prisma.recreation_spatial_submission.findUnique as any).mockResolvedValue({
      adjudication_report_document_uri:
        'https://sncsc.example.com/documents/abc',
    });
    (
      sncscStatusRequestService.fetchAdjudicationReportContent as any
    ).mockResolvedValue({
      contentType: 'application/pdf',
      content: Buffer.from('pdf-bytes'),
    });

    const result =
      await service.getPendingRequestAdjudicationReport('app-guid-123');

    expect(prisma.recreation_spatial_submission.findUnique).toHaveBeenCalled();
    expect(
      sncscStatusRequestService.fetchAdjudicationReportContent,
    ).toHaveBeenCalledWith('https://sncsc.example.com/documents/abc');
    expect(result.contentType).toBe('application/pdf');
  });

  it('should throw NotFoundException when submission is missing for adjudication report', async () => {
    (prisma.recreation_spatial_submission.findUnique as any).mockResolvedValue(
      null,
    );

    await expect(
      service.getPendingRequestAdjudicationReport('missing-guid'),
    ).rejects.toThrow(NotFoundException);
  });

  it('should throw NotFoundException when adjudication report URI is missing', async () => {
    (prisma.recreation_spatial_submission.findUnique as any).mockResolvedValue({
      adjudication_report_document_uri: null,
    });

    await expect(
      service.getPendingRequestAdjudicationReport('app-guid-123'),
    ).rejects.toThrow(NotFoundException);
  });

  it('should throw InternalServerErrorException when SNCSC service is unavailable', async () => {
    (prisma.recreation_spatial_submission.findUnique as any).mockResolvedValue({
      adjudication_report_document_uri:
        'https://sncsc.example.com/documents/abc',
    });

    const serviceWithoutSncsc = new RecreationResourceService(repo, prisma);

    await expect(
      serviceWithoutSncsc.getPendingRequestAdjudicationReport('app-guid-123'),
    ).rejects.toThrow(InternalServerErrorException);
  });

  it('should map admin search results into response DTO shape', async () => {
    const query: AdminSearchQueryDto = {
      q: 'lake',
      page_size: 50,
    };
    (repo.searchResources as any).mockResolvedValue({
      total: 1,
      data: [
        {
          rec_resource_id: 'REC123',
          name: 'Blue Lake',
          closest_community: 'Hope',
          project_established_date: new Date('2024-06-10T00:00:00.000Z'),
          display_on_public_site: true,
          updated_at: new Date('2024-06-10T00:00:00.000Z'),
          recreation_activity: [
            {
              recreation_activity: {
                description: 'Fishing',
              },
            },
            {
              recreation_activity: {
                description: 'Hiking',
              },
            },
          ],
          recreation_access: [
            {
              recreation_access_code: {
                description: 'Walk in',
              },
            },
          ],
          recreation_fee: [
            {
              recreation_fee_code: 'D',
            },
          ],
          recreation_resource_reservation_info: {
            rec_resource_id: 'REC123',
            reservation_website: 'https://example.com',
            reservation_phone_number: null,
            reservation_email: null,
          },
          recreation_resource_type_view_admin: [
            {
              description: 'Recreation site',
              rec_resource_type_code: 'SIT',
            },
          ],
          recreation_district_code: {
            description: 'Chilliwack',
          },
          recreation_status: {
            recreation_status_code: {
              description: 'Open',
            },
            status_code: 1,
          },
          rec_status_code: null,
          _count: {
            recreation_defined_campsite: 5,
          },
          act_advisories_flat: [{ access_status_grouplabel: 'Open' }],
        },
      ],
    });

    const result = await service.searchResources(query);

    expect(repo.searchResources).toHaveBeenCalledWith(
      {
        ...query,
        page: 1,
        page_size: 50,
        sort: 'name:asc',
      },
      undefined,
    );
    expect(result).toEqual({
      data: [
        {
          rec_resource_id: 'REC123',
          name: 'Blue Lake',
          recreation_resource_type: 'Recreation site',
          recreation_resource_type_code: 'SIT',
          district_description: 'Chilliwack',
          display_on_public_site: true,
          closest_community: 'Hope',
          status: 'Open',
          status_code: 1,
          rec_status_code: null,
          rec_status_description: null,
          activities: ['Fishing', 'Hiking'],
          access_types: ['Walk in'],
          fee_indicators: ['Reservable', 'Has fees'],
          established_date: '2024-06-10',
          updated_at: '2024-06-10',
          campsite_count: 5,
          access_status_grouplabel: 'Open',
        },
      ],
      total: 1,
      page: 1,
      page_size: 50,
    });
  });

  it('should default missing search status to open', async () => {
    (repo.searchResources as any).mockResolvedValue({
      total: 1,
      data: [
        {
          rec_resource_id: 'REC124',
          name: 'No Status Lake',
          closest_community: '',
          project_established_date: null,
          display_on_public_site: true,
          recreation_activity: [],
          recreation_access: [],
          recreation_fee: [],
          recreation_resource_reservation_info: null,
          recreation_resource_type_view_admin: [],
          recreation_district_code: null,
          recreation_status: null,
          rec_status_code: null,
          _count: {
            recreation_defined_campsite: 0,
          },
        },
      ],
    });

    const result = await service.searchResources({});

    expect(result.data[0]).toMatchObject({
      status: OPEN_STATUS.DESCRIPTION,
      status_code: OPEN_STATUS.STATUS_CODE,
    });
  });

  it('should not mark a resource reservable when the reservation row has no contact info', async () => {
    // Staff flagging a resource as not reservable nulls the contact columns but
    // leaves the row behind, so row existence alone must not add 'Reservable'.
    (repo.searchResources as any).mockResolvedValue({
      total: 1,
      data: [
        {
          rec_resource_id: 'REC125',
          name: 'Not Reservable Lake',
          closest_community: '',
          project_established_date: null,
          display_on_public_site: true,
          recreation_activity: [],
          recreation_access: [],
          recreation_fee: [],
          recreation_resource_reservation_info: {
            rec_resource_id: 'REC125',
            reservation_website: null,
            reservation_phone_number: '   ',
            reservation_email: '',
          },
          recreation_resource_type_view_admin: [],
          recreation_district_code: null,
          recreation_status: null,
          rec_status_code: null,
          _count: {
            recreation_defined_campsite: 0,
          },
        },
      ],
    });

    const result = await service.searchResources({});

    expect(result.data[0]?.fee_indicators).toEqual(['No fees']);
  });

  it('should normalize derived list values alphabetically', async () => {
    const query: AdminSearchQueryDto = {};
    (repo.searchResources as any).mockResolvedValue({
      total: 1,
      data: [
        {
          rec_resource_id: 'REC200',
          name: 'Test Lake',
          closest_community: 'Hope',
          established_date: null,
          updated_at: null,
          display_on_public_site: true,
          rec_status_code: null,
          recreation_activity: [
            {
              recreation_activity: {
                description: 'Hiking',
              },
            },
            {
              recreation_activity: {
                description: 'Fishing',
              },
            },
          ],
          recreation_access: [
            {
              recreation_access_code: {
                description: 'Road',
              },
            },
            {
              recreation_access_code: {
                description: 'Boat',
              },
            },
          ],
          recreation_fee: [],
          recreation_resource_reservation_info: null,
          recreation_resource_type_view_admin: [
            {
              description: 'Trail',
              rec_resource_type_code: 'RTR',
            },
          ],
          recreation_district_code: null,
          recreation_status: null,
          _count: {
            recreation_defined_campsite: 0,
          },
        },
      ],
    });

    const result = await service.searchResources(query);

    expect(result.data[0]).toMatchObject({
      activities: ['Fishing', 'Hiking'],
      access_types: ['Boat', 'Road'],
    });
  });

  it('should apply default paging, remove blank duplicates, and map missing optionals safely', async () => {
    (repo.searchResources as any).mockResolvedValue({
      total: 1,
      data: [
        {
          rec_resource_id: 'REC201',
          name: null,
          closest_community: null,
          project_established_date: null,
          updated_at: null,
          display_on_public_site: null,
          rec_status_code: null,
          recreation_activity: [
            {
              recreation_activity: {
                description: ' hiking ',
              },
            },
            {
              recreation_activity: {
                description: 'Hiking',
              },
            },
            {
              recreation_activity: {
                description: ' ',
              },
            },
          ],
          recreation_access: [
            {
              recreation_access_code: {
                description: ' boat ',
              },
            },
            {
              recreation_access_code: {
                description: 'Boat',
              },
            },
          ],
          recreation_fee: [],
          recreation_resource_reservation_info: null,
          recreation_resource_type_view_admin: [],
          recreation_district_code: null,
          recreation_status: null,
          _count: {},
        },
      ],
    });

    const result = await service.searchResources({});

    expect(repo.searchResources).toHaveBeenCalledWith(
      {
        page: 1,
        page_size: 25,
        sort: 'name:asc',
      },
      undefined,
    );
    expect(result).toEqual({
      data: [
        {
          rec_resource_id: 'REC201',
          name: '',
          recreation_resource_type: '',
          recreation_resource_type_code: '',
          district_description: '',
          display_on_public_site: false,
          closest_community: '',
          activities: ['hiking', 'Hiking'],
          access_types: ['boat', 'Boat'],
          fee_indicators: ['No fees'],
          status: OPEN_STATUS.DESCRIPTION,
          status_code: OPEN_STATUS.STATUS_CODE,
          rec_status_code: null,
          rec_status_description: null,
          established_date: null,
          updated_at: null,
          campsite_count: 0,
          access_status_grouplabel: null,
        },
      ],
      total: 1,
      page: 1,
      page_size: 25,
    });
  });

  it('should map access_status_grouplabel from first advisory when present', async () => {
    (repo.searchResources as any).mockResolvedValue({
      total: 1,
      data: [
        {
          rec_resource_id: 'REC300',
          name: 'Closure Lake',
          closest_community: 'Hope',
          project_established_date: null,
          display_on_public_site: true,
          rec_status_code: null,
          recreation_activity: [],
          recreation_access: [],
          recreation_fee: [],
          recreation_resource_reservation_info: null,
          recreation_resource_type_view_admin: [],
          recreation_district_code: null,
          recreation_status: null,
          _count: { recreation_defined_campsite: 0 },
          act_advisories_flat: [{ access_status_grouplabel: 'Closed' }],
        },
      ],
    });

    const result = await service.searchResources({});

    expect(result.data[0]?.access_status_grouplabel).toBe('Closed');
  });

  it('should set access_status_grouplabel to null when act_advisories_flat is empty', async () => {
    (repo.searchResources as any).mockResolvedValue({
      total: 1,
      data: [
        {
          rec_resource_id: 'REC301',
          name: 'Open Lake',
          closest_community: 'Hope',
          project_established_date: null,
          display_on_public_site: true,
          rec_status_code: null,
          recreation_activity: [],
          recreation_access: [],
          recreation_fee: [],
          recreation_resource_reservation_info: null,
          recreation_resource_type_view_admin: [],
          recreation_district_code: null,
          recreation_status: null,
          _count: { recreation_defined_campsite: 0 },
          act_advisories_flat: [],
        },
      ],
    });

    const result = await service.searchResources({});

    expect(result.data[0]?.access_status_grouplabel).toBeNull();
  });

  it('should set access_status_grouplabel to null when act_advisories_flat is absent', async () => {
    (repo.searchResources as any).mockResolvedValue({
      total: 1,
      data: [
        {
          rec_resource_id: 'REC302',
          name: 'No Advisory Lake',
          closest_community: 'Hope',
          project_established_date: null,
          display_on_public_site: true,
          rec_status_code: null,
          recreation_activity: [],
          recreation_access: [],
          recreation_fee: [],
          recreation_resource_reservation_info: null,
          recreation_resource_type_view_admin: [],
          recreation_district_code: null,
          recreation_status: null,
          _count: { recreation_defined_campsite: 0 },
        },
      ],
    });

    const result = await service.searchResources({});

    expect(result.data[0]?.access_status_grouplabel).toBeNull();
  });

  it('should return cached search results when the same query/options are repeated', async () => {
    (repo.searchResources as any).mockResolvedValue({
      total: 1,
      data: [
        {
          rec_resource_id: 'REC-CACHE-1',
          name: 'Cached Lake',
          closest_community: 'Hope',
          project_established_date: null,
          display_on_public_site: true,
          rec_status_code: null,
          recreation_activity: [],
          recreation_access: [],
          recreation_fee: [],
          recreation_resource_reservation_info: null,
          recreation_resource_type_view_admin: [],
          recreation_district_code: null,
          recreation_status: null,
          _count: { recreation_defined_campsite: 0 },
        },
      ],
    });

    const query: AdminSearchQueryDto = {
      q: 'cache-me',
      page: 1,
      page_size: 25,
    };

    const first = await service.searchResources(query, {
      includeArchived: true,
    });
    const second = await service.searchResources(query, {
      includeArchived: true,
    });

    expect(repo.searchResources).toHaveBeenCalledTimes(1);
    expect(second).toEqual(first);
  });

  it('should build and cache summary response from repository data', async () => {
    (repo.findSummaryById as any).mockResolvedValue({
      rec_resource_id: 'REC-SUM-1',
      name: 'Summary Lake',
      updated_at: new Date('2026-01-01T00:00:00.000Z'),
      closest_community: 'Hope',
      recreation_resource_type_view_admin: [
        { description: 'Trail', rec_resource_type_code: 'TRL' },
      ],
      display_on_public_site: true,
      recreation_status: {
        recreation_status_code: { description: 'Open' },
        comment: 'ok',
        status_code: 1,
      },
      recreation_district_code: {
        description: 'District 1',
        district_code: 'D1',
      },
      rec_status_code: null,
      recreation_resource_status_code_rel: { description: 'Active' },
      act_advisories_flat: [{ access_status_grouplabel: 'Open' }],
    });
    (prisma.natural_resource_org_unit.findUnique as any).mockResolvedValue({
      org_unit_code: 'DCC',
      org_unit_name: 'Chilliwack Natural Resource District',
    });

    const first = await service.findOneSummary('REC-SUM-1');
    const second = await service.findOneSummary('REC-SUM-1');

    expect(repo.findSummaryById).toHaveBeenCalledTimes(1);
    expect(prisma.natural_resource_org_unit.findUnique).toHaveBeenCalledTimes(
      1,
    );
    expect(first).toMatchObject({
      rec_resource_id: 'REC-SUM-1',
      name: 'Summary Lake',
      rec_resource_type: 'Trail',
      rec_resource_type_code: 'TRL',
      rec_status_description: 'Active',
      natural_resource_org_unit_name: 'Chilliwack Natural Resource District',
      natural_resource_org_unit_code: 'DCC',
      access_status_grouplabel: 'Open',
    });
    expect(second).toEqual(first);
  });

  it('should return null when summary resource is not found', async () => {
    (repo.findSummaryById as any).mockResolvedValue(null);

    const result = await service.findOneSummary('REC-MISSING');

    expect(result).toBeNull();
    expect(prisma.natural_resource_org_unit.findUnique).not.toHaveBeenCalled();
  });

  it('should use only the first advisory for access_status_grouplabel', async () => {
    (repo.searchResources as any).mockResolvedValue({
      total: 1,
      data: [
        {
          rec_resource_id: 'REC303',
          name: 'Multi Advisory Lake',
          closest_community: 'Hope',
          project_established_date: null,
          display_on_public_site: true,
          rec_status_code: null,
          recreation_activity: [],
          recreation_access: [],
          recreation_fee: [],
          recreation_resource_reservation_info: null,
          recreation_resource_type_view_admin: [],
          recreation_district_code: null,
          recreation_status: null,
          _count: { recreation_defined_campsite: 0 },
          act_advisories_flat: [
            { access_status_grouplabel: 'Caution' },
            { access_status_grouplabel: 'Closed' },
          ],
        },
      ],
    });

    const result = await service.searchResources({});

    expect(result.data[0]?.access_status_grouplabel).toBe('Caution');
  });
});

describe('RecreationResourceService - findOne', () => {
  let service: RecreationResourceService;
  let repo: RecreationResourceRepository;
  let prisma: PrismaService;

  beforeEach(() => {
    repo = {
      findOneById: vi.fn(),
    } as unknown as RecreationResourceRepository;
    prisma = {
      $queryRawTyped: vi.fn(),
      recreation_spatial_submission: {
        findFirst: vi.fn(),
      },
    } as unknown as PrismaService;
    service = new RecreationResourceService(repo, prisma);
  });

  const baseFindOneResource = {
    rec_resource_id: 'id',
    name: 'Test Name',
    closest_community: 'Test Community',
    recreation_site_description: { description: 'desc' },
    recreation_driving_direction: { description: 'drive' },
    maintenance_standard_code: 'U',
    recreation_resource_type_view_admin: [{ description: 'TypeDesc' }],
    recreation_access: [],
    recreation_activity: [],
    recreation_status: null,
    _count: { recreation_defined_campsite: 0 },
    recreation_structure: [],
    recreation_district_code: null,
    act_advisories_flat: [],
  };

  const baseGeometryData = [
    {
      spatial_feature_geometry: null,
      site_point_geometry: null,
    },
  ];

  it('should return null if resource not found', async () => {
    (repo.findOneById as any).mockResolvedValue(null);
    const result = await service.findOne('notfound');
    expect(result).toBeNull();
  });

  it('should format and return resource detail if found', async () => {
    process.env.FOREST_CLIENT_API_URL = 'https://forest-client.example.com';
    process.env.FOREST_CLIENT_API_KEY = 'test-key';

    (prisma as any).natural_resource_org_unit = {
      findUnique: vi.fn(),
    };
    const resource = {
      rec_resource_id: 'id1',
      name: 'Test Name',
      closest_community: 'Test Community',
      recreation_site_description: { description: 'desc' },
      recreation_driving_direction: { description: 'drive' },
      maintenance_standard_code: 'U',
      recreation_resource_type_view_admin: [{ description: 'TypeDesc' }],
      recreation_access: [
        { recreation_access_code: { description: 'Road' } },
        { recreation_access_code: { description: 'Boat-in' } },
      ],
      recreation_activity: [
        {
          recreation_activity: {
            description: 'Hiking',
            recreation_activity_code: 1,
          },
        },
      ],
      recreation_status: {
        recreation_status_code: { description: 'Open' },
        comment: 'All good',
        status_code: 1,
      },
      _count: { recreation_defined_campsite: 5 },
      recreation_structure: [
        { recreation_structure_code: { description: 'Toilet' } },
        { recreation_structure_code: { description: 'Table' } },
      ],
      recreation_district_code: {
        description: 'District',
        district_code: 'D1',
      },
      act_advisories_flat: [{ access_status_grouplabel: 'Closed' }],
    };
    const geometryData = [
      {
        spatial_feature_geometry: null,
        site_point_geometry: null,
      },
    ];
    const mockNaturalResource = {
      org_unit_code: 'NR1',
      org_unit_name: 'Natural Resource Unit 1',
    };
    (repo.findOneById as any).mockResolvedValue(resource);
    (prisma.$queryRawTyped as any).mockResolvedValue(geometryData);
    (prisma as any).recreation_spatial_submission.findFirst.mockResolvedValue({
      org_unit_code: 'DSI',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        text: vi.fn().mockResolvedValue(
          JSON.stringify([
            {
              acronym: 'DSI',
              clientNumber: '000105202',
              clientName: '00 District Manager South Island (DSI)',
            },
          ]),
        ),
      }),
    );
    (prisma as any).natural_resource_org_unit.findUnique.mockResolvedValue(
      mockNaturalResource,
    );
    const result = await service.findOne('id1');
    expect(result).toMatchObject({
      rec_resource_id: 'id1',
      name: 'Test Name',
      closest_community: 'Test Community',
      description: 'desc',
      driving_directions: 'drive',
      rec_resource_type: 'TypeDesc',
      recreation_activity: [
        { description: 'Hiking', recreation_activity_code: 1 },
      ],
      recreation_status: {
        description: 'Open',
        comment: 'All good',
        status_code: 1,
      },
      campsite_count: 5,
      recreation_structure: { has_toilet: true, has_table: true },
      recreation_district: { description: 'District', district_code: 'D1' },
      natural_resource_org_unit_name: 'Natural Resource Unit 1',
      natural_resource_org_unit_code: 'NR1',
      licensee: '000105202 00 District Manager South Island (DSI)',
    });

    vi.unstubAllGlobals();
  });

  it('should return null licensee when latest approved submission is missing', async () => {
    (prisma as any).natural_resource_org_unit = {
      findUnique: vi.fn().mockResolvedValue(null),
    };
    (prisma as any).recreation_spatial_submission.findFirst.mockResolvedValue(
      null,
    );
    (repo.findOneById as any).mockResolvedValue({
      rec_resource_id: 'id2',
      name: 'Test Name',
      closest_community: 'Test Community',
      recreation_site_description: { description: 'desc' },
      recreation_driving_direction: { description: 'drive' },
      maintenance_standard_code: 'U',
      recreation_resource_type_view_admin: [{ description: 'TypeDesc' }],
      recreation_access: [],
      recreation_activity: [],
      recreation_status: null,
      _count: { recreation_defined_campsite: 0 },
      recreation_structure: [],
      recreation_district_code: null,
      act_advisories_flat: [],
    });
    (prisma.$queryRawTyped as any).mockResolvedValue([
      {
        spatial_feature_geometry: null,
        site_point_geometry: null,
      },
    ]);

    const result = await service.findOne('id2');

    expect(result?.licensee).toBeNull();
  });

  it('should return null licensee when approved submission org unit is blank', async () => {
    process.env.FOREST_CLIENT_API_URL = 'https://forest-client.example.com';
    process.env.FOREST_CLIENT_API_KEY = 'test-key';

    (prisma as any).natural_resource_org_unit = {
      findUnique: vi.fn().mockResolvedValue(null),
    };
    (repo.findOneById as any).mockResolvedValue({
      ...baseFindOneResource,
      rec_resource_id: 'id-blank-org-unit',
    });
    (prisma.$queryRawTyped as any).mockResolvedValue(baseGeometryData);
    (prisma as any).recreation_spatial_submission.findFirst.mockResolvedValue({
      org_unit_code: '   ',
    });
    vi.stubGlobal('fetch', vi.fn());

    const result = await service.findOne('id-blank-org-unit');

    expect(result?.licensee).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('should return null licensee when forest client lookup throws', async () => {
    process.env.FOREST_CLIENT_API_URL = 'https://forest-client.example.com/';
    process.env.FOREST_CLIENT_API_KEY = 'test-key';

    (prisma as any).natural_resource_org_unit = {
      findUnique: vi.fn().mockResolvedValue(null),
    };
    (repo.findOneById as any).mockResolvedValue({
      ...baseFindOneResource,
      rec_resource_id: 'id-fetch-throws',
    });
    (prisma.$queryRawTyped as any).mockResolvedValue(baseGeometryData);
    (prisma as any).recreation_spatial_submission.findFirst.mockResolvedValue({
      org_unit_code: 'dsi',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('network error')),
    );

    const result = await service.findOne('id-fetch-throws');

    expect(fetch).toHaveBeenCalledWith(
      'https://forest-client.example.com/api/clients/findByAcronym?acronym=DSI',
      expect.anything(),
    );
    expect(result?.licensee).toBeNull();
    vi.unstubAllGlobals();
  });

  it('should return null licensee when forest client results do not match acronym', async () => {
    process.env.FOREST_CLIENT_API_URL = 'https://forest-client.example.com';
    process.env.FOREST_CLIENT_API_KEY = 'test-key';

    (prisma as any).natural_resource_org_unit = {
      findUnique: vi.fn().mockResolvedValue(null),
    };
    (repo.findOneById as any).mockResolvedValue({
      ...baseFindOneResource,
      rec_resource_id: 'id-acronym-miss',
    });
    (prisma.$queryRawTyped as any).mockResolvedValue(baseGeometryData);
    (prisma as any).recreation_spatial_submission.findFirst.mockResolvedValue({
      org_unit_code: 'DSI',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        text: vi.fn().mockResolvedValue(
          JSON.stringify([
            {
              acronym: 'ABC',
              clientNumber: '123',
              clientName: 'Wrong Client',
            },
          ]),
        ),
      }),
    );

    const result = await service.findOne('id-acronym-miss');

    expect(result?.licensee).toBeNull();
    vi.unstubAllGlobals();
  });

  it('should map numeric submission org unit values to org_unit_code before client lookup', async () => {
    process.env.FOREST_CLIENT_API_URL = 'https://forest-client.example.com';
    process.env.FOREST_CLIENT_API_KEY = 'test-key';

    (prisma as any).natural_resource_org_unit = {
      findUnique: vi.fn().mockResolvedValue({
        org_unit_code: 'dsi',
      }),
    };
    (repo.findOneById as any).mockResolvedValue({
      ...baseFindOneResource,
      rec_resource_id: 'id-numeric-org-unit',
    });
    (prisma.$queryRawTyped as any).mockResolvedValue(baseGeometryData);
    (prisma as any).recreation_spatial_submission.findFirst.mockResolvedValue({
      org_unit_code: '15',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        text: vi.fn().mockResolvedValue(
          JSON.stringify([
            {
              acronym: 'DSI',
              clientNumber: '000105202',
              clientName: '00 District Manager South Island (DSI)',
            },
          ]),
        ),
      }),
    );

    const result = await service.findOne('id-numeric-org-unit');

    expect(
      (prisma as any).natural_resource_org_unit.findUnique,
    ).toHaveBeenCalledWith({
      where: { rec_resource_id: 'id-numeric-org-unit' },
      select: { org_unit_code: true },
    });
    expect(fetch).toHaveBeenCalledWith(
      'https://forest-client.example.com/api/clients/findByAcronym?acronym=DSI',
      expect.objectContaining({
        headers: expect.objectContaining({ 'X-API-KEY': 'test-key' }),
      }),
    );
    expect(result?.licensee).toBe(
      '000105202 00 District Manager South Island (DSI)',
    );
    vi.unstubAllGlobals();
  });

  it('should return null licensee when forest client API key is missing', async () => {
    process.env.FOREST_CLIENT_API_URL = 'https://forest-client.example.com';
    delete process.env.FOREST_CLIENT_API_KEY;

    (prisma as any).natural_resource_org_unit = {
      findUnique: vi.fn().mockResolvedValue(null),
    };
    (repo.findOneById as any).mockResolvedValue({
      ...baseFindOneResource,
      rec_resource_id: 'id3',
    });
    (prisma.$queryRawTyped as any).mockResolvedValue(baseGeometryData);
    (prisma as any).recreation_spatial_submission.findFirst.mockResolvedValue({
      org_unit_code: 'DSI',
    });
    vi.stubGlobal('fetch', vi.fn());

    const result = await service.findOne('id3');

    expect(result?.licensee).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('should return null licensee when forest client lookup response is not ok', async () => {
    process.env.FOREST_CLIENT_API_URL = 'https://forest-client.example.com';
    process.env.FOREST_CLIENT_API_KEY = 'test-key';

    (prisma as any).natural_resource_org_unit = {
      findUnique: vi.fn().mockResolvedValue(null),
    };
    (repo.findOneById as any).mockResolvedValue({
      ...baseFindOneResource,
      rec_resource_id: 'id4',
    });
    (prisma.$queryRawTyped as any).mockResolvedValue(baseGeometryData);
    (prisma as any).recreation_spatial_submission.findFirst.mockResolvedValue({
      org_unit_code: 'DSI',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        text: vi.fn().mockResolvedValue('[]'),
      }),
    );

    const result = await service.findOne('id4');

    expect(result?.licensee).toBeNull();
    vi.unstubAllGlobals();
  });

  it('should return null licensee when forest client record has missing required fields', async () => {
    process.env.FOREST_CLIENT_API_URL = 'https://forest-client.example.com';
    process.env.FOREST_CLIENT_API_KEY = 'test-key';

    (prisma as any).natural_resource_org_unit = {
      findUnique: vi.fn().mockResolvedValue(null),
    };
    (repo.findOneById as any).mockResolvedValue({
      ...baseFindOneResource,
      rec_resource_id: 'id5',
    });
    (prisma.$queryRawTyped as any).mockResolvedValue(baseGeometryData);
    (prisma as any).recreation_spatial_submission.findFirst.mockResolvedValue({
      org_unit_code: 'DSI',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        text: vi.fn().mockResolvedValue(
          JSON.stringify([
            {
              acronym: 'DSI',
              clientNumber: ' ',
              clientName: 'District South Island',
            },
          ]),
        ),
      }),
    );

    const result = await service.findOne('id5');

    expect(result?.licensee).toBeNull();
    vi.unstubAllGlobals();
  });

  it('should return null licensee when forest client payload is malformed', async () => {
    process.env.FOREST_CLIENT_API_URL = 'https://forest-client.example.com';
    process.env.FOREST_CLIENT_API_KEY = 'test-key';

    (prisma as any).natural_resource_org_unit = {
      findUnique: vi.fn().mockResolvedValue(null),
    };
    (repo.findOneById as any).mockResolvedValue({
      ...baseFindOneResource,
      rec_resource_id: 'id6',
    });
    (prisma.$queryRawTyped as any).mockResolvedValue(baseGeometryData);
    (prisma as any).recreation_spatial_submission.findFirst.mockResolvedValue({
      org_unit_code: 'DSI',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        text: vi.fn().mockResolvedValue('not-json'),
      }),
    );

    const result = await service.findOne('id6');

    expect(result?.licensee).toBeNull();
    vi.unstubAllGlobals();
  });
});

describe('RecreationResourceService - isValidSuggestion', () => {
  let service: RecreationResourceService;
  beforeEach(() => {
    service = new RecreationResourceService({} as any, {} as any);
  });
  it('should return true for valid suggestion', () => {
    const item = {
      rec_resource_id: 'id',
      name: 'name',
      recreation_resource_type: 'type',
      recreation_resource_type_code: 'code',
      district_description: 'desc',
    };
    expect((service as any).isValidSuggestion(item)).toBe(true);
  });
  it('should return false for missing fields', () => {
    const item = {
      rec_resource_id: null,
      name: 'name',
      recreation_resource_type: 'type',
      recreation_resource_type_code: 'code',
      district_description: 'desc',
    };
    expect((service as any).isValidSuggestion(item)).toBe(false);
  });
});

describe('RecreationResourceService - update', () => {
  let service: RecreationResourceService;
  let repo: RecreationResourceRepository;
  let prisma: PrismaService;

  beforeEach(() => {
    repo = {
      update: vi.fn(),
    } as unknown as RecreationResourceRepository;
    prisma = {
      $queryRawTyped: vi.fn(),
    } as unknown as PrismaService;
    service = new RecreationResourceService(repo, prisma);
  });

  it('should call repository update and format result with complete data', async () => {
    const updateData: UpdateRecreationResourceDto = {
      maintenance_standard_code: '1',
      status_code: 1,
    };
    const mockUpdatedResource = {
      rec_resource_id: 'REC123',
      name: 'Test Resource',
      closest_community: 'Test',
      recreation_site_description: { description: 'desc' },
      recreation_driving_direction: { description: 'drive' },
      maintenance_standard_code: '1',
      recreation_maintenance_standard_code: { description: 'Standard 1' },
      recreation_resource_type_view_admin: [{ description: 'Type' }],
      recreation_access: [],
      recreation_activity: [],
      recreation_status: {
        recreation_status_code: { description: 'Open' },
        comment: '',
        status_code: 1,
      },
      _count: { recreation_defined_campsite: 0 },
      recreation_structure: [],
      recreation_district_code: null,
      recreation_control_access_code: null,
      act_advisories_flat: [{ access_status_grouplabel: 'Closed' }],
    };

    const mockGeometry = [
      {
        spatial_feature_geometry: null,
        site_point_geometry: null,
      },
    ];

    (repo.update as any).mockResolvedValue(mockUpdatedResource);
    (prisma.$queryRawTyped as any).mockResolvedValue(mockGeometry);

    const result = await service.update('REC123', updateData);

    expect(repo.update).toHaveBeenCalledWith('REC123', updateData);
    expect(prisma.$queryRawTyped).toHaveBeenCalled();
    expect(result).toBeDefined();
    expect(result.rec_resource_id).toBe('REC123');
    expect(result.name).toBe('Test Resource');
  });

  it('should format result correctly with all optional fields present', async () => {
    const updateData: UpdateRecreationResourceDto = {
      maintenance_standard_code: '2',
      control_access_code: 'Y',
    };
    const mockUpdatedResource = {
      rec_resource_id: 'REC456',
      name: 'Complete Resource',
      closest_community: 'Community Name',
      recreation_site_description: { description: 'Full description' },
      recreation_driving_direction: { description: 'Detailed directions' },
      maintenance_standard_code: '2',
      recreation_maintenance_standard_code: { description: 'Standard 2' },
      recreation_resource_type_view_admin: [{ description: 'Campground' }],
      recreation_access: [
        { recreation_access_code: { description: 'Road' } },
        { recreation_access_code: { description: 'Boat-in' } },
      ],
      recreation_activity: [
        {
          recreation_activity: {
            description: 'Camping',
            recreation_activity_code: 1,
          },
        },
      ],
      recreation_status: {
        recreation_status_code: { description: 'Open' },
        comment: 'Fully operational',
        status_code: 1,
      },
      _count: { recreation_defined_campsite: 10 },
      recreation_structure: [
        { recreation_structure_code: { description: 'Toilet' } },
        { recreation_structure_code: { description: 'Table' } },
      ],
      recreation_district_code: {
        description: 'Test District',
        district_code: 'TD',
      },
      recreation_control_access_code: {
        description: 'Controlled',
        control_access_code: 'Y',
      },
      act_advisories_flat: [{ access_status_grouplabel: 'Closed' }],
    };

    const mockGeometry = [
      {
        spatial_feature_geometry: { type: 'Point', coordinates: [1, 2] },
        site_point_geometry: { type: 'Point', coordinates: [3, 4] },
      },
    ];

    (repo.update as any).mockResolvedValue(mockUpdatedResource);
    (prisma.$queryRawTyped as any).mockResolvedValue(mockGeometry);

    const result = await service.update('REC456', updateData);

    expect(result).toMatchObject({
      rec_resource_id: 'REC456',
      name: 'Complete Resource',
      maintenance_standard: {
        description: 'Standard 2',
        maintenance_standard_code: '2',
      },
      recreation_activity: [
        { description: 'Camping', recreation_activity_code: 1 },
      ],
      campsite_count: 10,
      recreation_structure: { has_toilet: true, has_table: true },
    });
  });
});

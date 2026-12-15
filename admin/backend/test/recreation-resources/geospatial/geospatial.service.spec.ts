import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@generated/prisma';
import { PrismaService } from '@/prisma.service';
import { SncscStatusRequestService } from '@/sncsc/sncsc-status-request.service';
import { GeospatialService } from '@/recreation-resources/geospatial/geospatial.service';

describe('GeospatialService', () => {
  let service: GeospatialService;
  let prismaMock: any;
  let sncscStatusRequestServiceMock: any;
  let exhibitAServiceMock: any;

  beforeEach(() => {
    vi.clearAllMocks();

    prismaMock = {
      $queryRawTyped: vi.fn(),
      $queryRawUnsafe: vi.fn(),
      $queryRaw: vi.fn(),
      $executeRaw: vi.fn(),
      $executeRawUnsafe: vi.fn(),
      $transaction: vi.fn(async (callback) => callback(prismaMock)),
      recreation_map_feature: {
        findMany: vi.fn(),
        findFirst: vi.fn(),
      },
      recreation_resource: {
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      natural_resource_org_unit: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
      },
      recreation_spatial_submission: {
        findFirst: vi.fn(),
        update: vi.fn(),
      },
    };

    sncscStatusRequestServiceMock = {
      createStatusRequest: vi.fn().mockResolvedValue('status-request-guid'),
    };

    exhibitAServiceMock = {
      autoGenerateForApplicationGuid: vi.fn().mockResolvedValue(undefined),
    };

    process.env.FOREST_CLIENT_API_URL = 'https://forest-client-api.example.ca';
    process.env.FOREST_CLIENT_API_KEY = 'test-api-key';

    service = new GeospatialService(
      prismaMock as unknown as PrismaService,
      sncscStatusRequestServiceMock as unknown as SncscStatusRequestService,
      exhibitAServiceMock,
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('resolveOrgUnitClientInfo', () => {
    it('fetches client number and name from Forest Client API when org unit code is DND', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        text: vi.fn().mockResolvedValue(
          JSON.stringify([
            {
              acronym: 'DND',
              clientName: 'DISTRICT MANAGER NADINA (DND)',
              clientNumber: '00133887',
            },
          ]),
        ),
      });
      vi.stubGlobal('fetch', fetchMock);

      const result = await (service as any).resolveOrgUnitClientInfo('DND');

      expect(result).toEqual({
        client_number: '00133887',
        client_name: 'DISTRICT MANAGER NADINA (DND)',
      });
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/api/clients/findByAcronym?acronym=DND'),
        expect.objectContaining({
          headers: expect.objectContaining({
            'X-API-KEY': 'test-api-key',
          }),
        }),
      );
    });

    it('throws when Forest Client API URL is not configured', async () => {
      delete process.env.FOREST_CLIENT_API_URL;

      await expect(
        (service as any).resolveOrgUnitClientInfo('DND'),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws when Forest Client API key is not configured', async () => {
      delete process.env.FOREST_CLIENT_API_KEY;

      await expect(
        (service as any).resolveOrgUnitClientInfo('DND'),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws when Forest Client API returns non-2xx', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: false,
          text: vi.fn().mockResolvedValue('nope'),
        }),
      );

      await expect(
        (service as any).resolveOrgUnitClientInfo('DND'),
      ).rejects.toThrow(/Unable to resolve client info from Forest Client API/);
    });

    it('throws when Forest Client API returns invalid JSON', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          text: vi.fn().mockResolvedValue('not json'),
        }),
      );

      await expect(
        (service as any).resolveOrgUnitClientInfo('DND'),
      ).rejects.toThrow(/returned invalid JSON/);
    });

    it('throws when Forest Client API response has no matching complete mapping', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          text: vi.fn().mockResolvedValue(
            JSON.stringify([
              {
                acronym: 'DND',
                clientName: 'District',
                clientNumber: '',
              },
            ]),
          ),
        }),
      );

      await expect(
        (service as any).resolveOrgUnitClientInfo('DND'),
      ).rejects.toThrow(/No client mapping was returned by Forest Client API/);
    });

    it('handles empty response body from Forest Client API gracefully before throwing no match', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          text: vi.fn().mockResolvedValue(''),
        }),
      );

      await expect(
        (service as any).resolveOrgUnitClientInfo('DND'),
      ).rejects.toThrow(/No client mapping was returned by Forest Client API/);
    });
  });

  describe('findGeospatialDataById', () => {
    it('returns null when geospatial query returns empty or undefined', async () => {
      prismaMock.$queryRawTyped.mockResolvedValueOnce([]);
      const result = await service.findGeospatialDataById('REC123');
      expect(result).toBeNull();
    });

    it('returns null when first element of geospatial query is undefined', async () => {
      prismaMock.$queryRawTyped.mockResolvedValueOnce([undefined]);
      prismaMock.$queryRaw.mockResolvedValueOnce([]);
      const result = await service.findGeospatialDataById('REC123');
      expect(result).toBeNull();
    });

    it('returns formatted geospatial DTO with sections when data exists', async () => {
      prismaMock.$queryRawTyped.mockResolvedValueOnce([
        {
          spatial_feature_geometry: ['geom1'],
          total_length_km: '10.5',
          total_area_hectares: '5.2',
          right_of_way_m: '15',
          site_point_geometry: 'point-geom',
          utm_zone: 10,
          utm_easting: 500000,
          utm_northing: 5450000,
          latitude: '49.2827',
          longitude: '-123.1207',
        },
      ]);

      prismaMock.$queryRaw.mockResolvedValueOnce([
        { section_id: 'Sec-1' },
        { section_id: null },
        { section_id: 'Sec-2' },
      ]);

      const result = await service.findGeospatialDataById('REC123');
      expect(result).toEqual({
        rec_resource_id: 'REC123',
        spatial_feature_geometry: ['geom1'],
        total_length_km: 10.5,
        total_area_hectares: 5.2,
        right_of_way_m: 15,
        site_point_geometry: 'point-geom',
        utm_zone: 10,
        utm_easting: 500000,
        utm_northing: 5450000,
        latitude: 49.2827,
        longitude: -123.1207,
        section_ids: ['Sec-1', 'Sec-2'],
      });

      const typedQueryArg = prismaMock.$queryRawTyped.mock.calls[0]?.[0] as {
        values?: unknown[];
      };
      expect(typedQueryArg.values?.[1]).toBe(false);

      const sectionQueryArg = prismaMock.$queryRaw.mock.calls[0]?.[0] as {
        values?: unknown[];
      };
      expect(sectionQueryArg.values?.[1]).toBe(false);
    });

    it('handles null numeric/geometry fields and nullish sessions array', async () => {
      prismaMock.$queryRawTyped.mockResolvedValueOnce([
        {
          spatial_feature_geometry: null,
          total_length_km: null,
          total_area_hectares: null,
          right_of_way_m: null,
          site_point_geometry: null,
          utm_zone: null,
          utm_easting: null,
          utm_northing: null,
          latitude: null,
          longitude: null,
        },
      ]);

      prismaMock.$queryRaw.mockResolvedValueOnce(null);

      const result = await service.findGeospatialDataById('REC123');
      expect(result).toEqual({
        rec_resource_id: 'REC123',
        spatial_feature_geometry: undefined,
        total_length_km: null,
        total_area_hectares: null,
        right_of_way_m: null,
        site_point_geometry: undefined,
        utm_zone: null,
        utm_easting: null,
        utm_northing: null,
        latitude: null,
        longitude: null,
        section_ids: [],
      });
    });

    it('can include pending map features for create-flow geospatial reloads', async () => {
      prismaMock.$queryRawTyped.mockResolvedValueOnce([
        {
          spatial_feature_geometry: ['geom-pending'],
          total_length_km: '1.0',
          total_area_hectares: '2.0',
          right_of_way_m: '3.0',
          site_point_geometry: null,
          utm_zone: null,
          utm_easting: null,
          utm_northing: null,
          latitude: null,
          longitude: null,
        },
      ]);

      prismaMock.$queryRaw.mockResolvedValueOnce([{ section_id: 'PEND-1' }]);

      const result = await service.findGeospatialDataById('REC123', {
        includePendingMapFeatures: true,
      });

      expect(result?.spatial_feature_geometry).toEqual(['geom-pending']);
      expect(result?.section_ids).toEqual(['PEND-1']);

      const typedQueryArg = prismaMock.$queryRawTyped.mock.calls[0]?.[0] as {
        values?: unknown[];
      };
      expect(typedQueryArg.values?.[1]).toBe(true);

      const sectionQueryArg = prismaMock.$queryRaw.mock.calls[0]?.[0] as {
        values?: unknown[];
      };
      expect(sectionQueryArg.values?.[1]).toBe(true);
    });

    it('collapses backend-generated split section IDs for frontend amend matching', async () => {
      prismaMock.$queryRawTyped.mockResolvedValueOnce([
        {
          spatial_feature_geometry: ['geom1'],
          total_length_km: '10.5',
          total_area_hectares: '5.2',
          right_of_way_m: '15',
          site_point_geometry: 'point-geom',
          utm_zone: 10,
          utm_easting: 500000,
          utm_northing: 5450000,
          latitude: '49.2827',
          longitude: '-123.1207',
        },
      ]);

      prismaMock.$queryRaw.mockResolvedValueOnce([
        { section_id: 'Trail-A-1' },
        { section_id: 'Trail-A-2' },
        { section_id: 'Trail-A-3' },
        { section_id: 'Trail-B' },
        { section_id: 'Trail-C-1' },
        { section_id: 'Trail-D-2' },
        { section_id: 'Trail-D-3' },
        { section_id: 'Trail-E-1' },
        { section_id: 'Trail-E-3' },
        { section_id: null },
      ]);

      const result = await service.findGeospatialDataById('REC123');

      expect(result?.section_ids).toEqual([
        'Trail-A',
        'Trail-B',
        'Trail-C-1',
        'Trail-D-2',
        'Trail-D-3',
        'Trail-E-1',
        'Trail-E-3',
      ]);
    });

    it('keeps invalid generated section IDs unchanged when suffix parsing is not valid for collapsing', async () => {
      const veryLargeSuffix = `Trail-${'9'.repeat(400)}`;

      prismaMock.$queryRawTyped.mockResolvedValueOnce([
        {
          spatial_feature_geometry: ['geom1'],
          total_length_km: '10.5',
          total_area_hectares: '5.2',
          right_of_way_m: '15',
          site_point_geometry: 'point-geom',
          utm_zone: 10,
          utm_easting: 500000,
          utm_northing: 5450000,
          latitude: '49.2827',
          longitude: '-123.1207',
        },
      ]);

      prismaMock.$queryRaw.mockResolvedValueOnce([
        { section_id: '-1' },
        { section_id: 'Trail-0' },
        { section_id: veryLargeSuffix },
        { section_id: 'Trail-A-1' },
        { section_id: 'Trail-A-2' },
      ]);

      const result = await service.findGeospatialDataById('REC123');

      expect(result?.section_ids).toEqual([
        '-1',
        'Trail-0',
        veryLargeSuffix,
        'Trail-A',
      ]);
    });
  });

  describe('map sheet lookup', () => {
    it('throws when BCGS service returns non-2xx response', async () => {
      prismaMock.$queryRaw.mockResolvedValueOnce([
        { geometry_wkt: 'POLYGON((0 0,0 1,1 1,0 0))' },
      ]);
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: false,
          status: 500,
          statusText: 'Server Error',
          text: vi.fn().mockResolvedValue('fail'),
        }),
      );

      await expect(service.getMapSheetsForExhibitA('REC123')).rejects.toThrow(
        /Unable to query BCGS map sheets/,
      );
    });

    it('returns empty map sheets when resource has no geometry envelope', async () => {
      prismaMock.$queryRaw.mockResolvedValueOnce([{ geometry_wkt: null }]);

      await expect(service.getMapSheetsForExhibitA('REC123')).resolves.toEqual({
        allMapSheets: [],
        bestMapSheet: null,
      });
    });

    it('returns empty map sheets when envelope query returns empty rows', async () => {
      prismaMock.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.getMapSheetsForExhibitA('REC123')).resolves.toEqual({
        allMapSheets: [],
        bestMapSheet: null,
      });
    });

    it('returns all intersecting map sheets and picks best by overlap area', async () => {
      prismaMock.$queryRaw.mockResolvedValueOnce([
        { geometry_wkt: 'POLYGON((0 0,0 1,1 1,0 0))' },
      ]);

      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          statusText: 'OK',
          text: vi.fn().mockResolvedValue(
            JSON.stringify({
              features: [
                {
                  attributes: {
                    MAP_TILE_DISPLAY_NAME: '82G.001',
                    SHAPE_AREA: 10,
                  },
                },
                {
                  attributes: {
                    MAP_TILE_DISPLAY_NAME: '82G.002',
                    SHAPE_AREA: 25,
                  },
                },
              ],
            }),
          ),
        }),
      );

      await expect(service.getMapSheetsForExhibitA('REC123')).resolves.toEqual({
        allMapSheets: ['82G.001', '82G.002'],
        bestMapSheet: '82G.002',
      });
    });

    it('handles empty body, missing features array, and missing candidate keys from BCGS service', async () => {
      prismaMock.$queryRaw.mockResolvedValueOnce([
        { geometry_wkt: 'POLYGON((0 0,0 1,1 1,0 0))' },
      ]);

      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          statusText: 'OK',
          text: vi.fn().mockResolvedValue(''),
        }),
      );

      await expect(service.getMapSheetsForExhibitA('REC123')).resolves.toEqual({
        allMapSheets: [],
        bestMapSheet: null,
      });

      prismaMock.$queryRaw.mockResolvedValueOnce([
        { geometry_wkt: 'POLYGON((0 0,0 1,1 1,0 0))' },
      ]);
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          statusText: 'OK',
          text: vi.fn().mockResolvedValue(
            JSON.stringify({
              features: [{ attributes: { UNRELATED: 'abc' } }, {}],
            }),
          ),
        }),
      );

      await expect(service.getMapSheetsForExhibitA('REC123')).resolves.toEqual({
        allMapSheets: [],
        bestMapSheet: null,
      });
    });

    it('throws when BCGS service returns invalid JSON', async () => {
      prismaMock.$queryRaw.mockResolvedValueOnce([
        { geometry_wkt: 'POLYGON((0 0,0 1,1 1,0 0))' },
      ]);
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          statusText: 'OK',
          text: vi.fn().mockResolvedValue('not-json'),
        }),
      );

      await expect(service.getMapSheetsForExhibitA('REC123')).rejects.toThrow(
        /invalid JSON/i,
      );
    });

    it('throws when BCGS service returns an error payload', async () => {
      prismaMock.$queryRaw.mockResolvedValueOnce([
        { geometry_wkt: 'POLYGON((0 0,0 1,1 1,0 0))' },
      ]);
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          statusText: 'OK',
          text: vi
            .fn()
            .mockResolvedValue(
              JSON.stringify({ error: { message: 'Map sheet service error' } }),
            ),
        }),
      );

      await expect(service.getMapSheetsForExhibitA('REC123')).rejects.toThrow(
        /Map sheet service error/,
      );
    });

    it('falls back to first valid map sheet when overlap features are unavailable', () => {
      const result = (service as any).chooseBestMapSheet([
        { mapSheet: '82G.100', raw: {} },
        { mapSheet: '82G.101', raw: {} },
      ]);

      expect(result).toBe('82G.100');
    });

    it('uses AREA as overlap fallback when SHAPE_AREA is missing', () => {
      const result = (service as any).chooseBestMapSheet(
        [
          { mapSheet: '82G.200', raw: {} },
          { mapSheet: '82G.201', raw: {} },
        ],
        [{ attributes: { AREA: 15 } }, { attributes: { AREA: 30 } }],
      );

      expect(result).toBe('82G.201');
    });

    it('falls back to first valid map sheet when ranked overlaps are empty', () => {
      const result = (service as any).chooseBestMapSheet(
        [{ mapSheet: '82G.900', raw: {} }],
        [{ attributes: {} }],
      );

      expect(result).toBe('82G.900');
    });

    it('handles whitespace-only mapSheet entries in chooseBestMapSheet when rawFeatures exist', () => {
      const result = (service as any).chooseBestMapSheet(
        [
          { mapSheet: '   ', raw: {} },
          { mapSheet: '82G.300', raw: {} },
        ],
        [
          { attributes: { SHAPE_AREA: 50 } },
          { attributes: { SHAPE_AREA: 10 } },
        ],
      );

      expect(result).toBe('82G.300');
    });
  });

  describe('spatial submission helpers', () => {
    const makeKnownRequestError = (code: string, target?: unknown): Error => {
      const err = Object.assign(new Error('known request error'), {
        code,
        meta: target === undefined ? undefined : { target },
      });
      Object.setPrototypeOf(
        err,
        Prisma.PrismaClientKnownRequestError.prototype,
      );
      return err;
    };

    it('returns empty feature request elements when a submission snapshot has no rows', async () => {
      const tx = {
        $queryRaw: vi.fn().mockResolvedValue([]),
      };

      await expect(
        (service as any).buildFeatureRequestElements(tx, 'app-guid-1'),
      ).resolves.toEqual([]);
      expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    });

    it('builds polygon and linear feature request elements', async () => {
      const tx = {
        $queryRaw: vi.fn().mockResolvedValue([
          {
            section_id: 'A',
            purpose_code: 'N',
            map_feature_guid: 'guid-a',
            feature_record_guid: 'record-guid-a',
            feature_business_identifier: 'REC123 SEC A',
            recreation_resource_type: 'SIT',
            recreation_resource_type_description: 'Campsite',
            geometry_type_code: 'P',
            geometry_json: JSON.stringify({
              type: 'MultiPolygon',
              coordinates: [],
            }),
          },
          {
            section_id: 'B',
            purpose_code: 'A',
            map_feature_guid: 'guid-b',
            feature_record_guid: 'record-guid-b',
            feature_business_identifier: 'REC123 SEC B',
            recreation_resource_type: null,
            recreation_resource_type_description: null,
            geometry_type_code: 'L',
            geometry_json: JSON.stringify({
              type: 'MultiLineString',
              coordinates: [
                [
                  [0, 0],
                  [1, 1],
                ],
              ],
            }),
          },
        ]),
      };

      const result = await (service as any).buildFeatureRequestElements(
        tx,
        'app-guid-1',
      );
      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({
        featureGeometryTypeCode: 'polygon',
        mapFeatureGuid: 'guid-a',
        mapFeatureTypeCode: 'SIT',
        featureName: 'Campsite',
        polygon: expect.objectContaining({
          type: 'MultiPolygon',
          crs: expect.any(Object),
        }),
      });
      expect(result[1]).toMatchObject({
        featureGeometryTypeCode: 'line',
        mapFeatureTypeCode: '',
        featureName: null,
        line: expect.objectContaining({
          type: 'LineString',
          crs: expect.any(Object),
        }),
      });
    });

    it('skips rows with missing geometry_json and infers geometryTypeCode from parsed geometry when column is null', async () => {
      const tx = {
        $queryRaw: vi.fn().mockResolvedValue([
          {
            section_id: 'SKIP',
            purpose_code: 'N',
            map_feature_guid: '',
            feature_record_guid: '',
            feature_business_identifier: null,
            recreation_resource_type: 'SIT',
            recreation_resource_type_description: null,
            geometry_type_code: null,
            geometry_json: null,
          },
          {
            section_id: 'POLY-INFERRED',
            purpose_code: 'N',
            map_feature_guid: '',
            feature_record_guid: '',
            feature_business_identifier: null,
            recreation_resource_type: 'SIT',
            recreation_resource_type_description: null,
            geometry_type_code: null,
            geometry_json: JSON.stringify({
              type: 'Polygon',
              coordinates: [],
            }),
          },
          {
            section_id: 'LINE-INFERRED',
            purpose_code: 'N',
            map_feature_guid: '',
            feature_record_guid: '',
            feature_business_identifier: null,
            recreation_resource_type: 'RTE',
            recreation_resource_type_description: null,
            geometry_type_code: null,
            geometry_json: JSON.stringify({
              type: 'LineString',
              coordinates: [],
            }),
          },
          {
            section_id: 'UNKNOWN-INFERRED',
            purpose_code: 'N',
            map_feature_guid: 'guid-unk',
            feature_record_guid: 'rec-unk',
            feature_business_identifier: null,
            recreation_resource_type: null,
            recreation_resource_type_description: null,
            geometry_type_code: null,
            geometry_json: JSON.stringify({
              type: 123,
              coordinates: [],
            }),
          },
        ]),
      };

      const result = await (service as any).buildFeatureRequestElements(
        tx,
        'app-guid-1',
      );
      expect(result).toHaveLength(3);
      expect(result[0]?.featureGeometryTypeCode).toBe('polygon');
      expect(result[0]?.mapFeatureGuid).toBeTruthy();
      expect(result[0]?.featureRecordGuid).toBeTruthy();
      expect(result[1]?.featureGeometryTypeCode).toBe('line');
      expect(result[2]?.featureGeometryTypeCode).toBe('line');
    });

    it('splits MultiLineString into one SNCSC linear element per line section', async () => {
      const tx = {
        $queryRaw: vi.fn().mockResolvedValue([
          {
            section_id: 'L1',
            purpose_code: 'A',
            map_feature_guid: 'guid-l1',
            feature_record_guid: 'record-guid-l1',
            feature_business_identifier: 'REC123 SEC L1',
            recreation_resource_type: 'RTE',
            geometry_type_code: 'L',
            geometry_json: JSON.stringify({
              type: 'MultiLineString',
              coordinates: [
                [
                  [0, 0],
                  [1, 1],
                ],
                [
                  [2, 2],
                  [3, 3],
                ],
              ],
            }),
          },
        ]),
      };

      const result = await (service as any).buildFeatureRequestElements(
        tx,
        'app-guid-1',
      );

      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({
        featureGeometryTypeCode: 'line',
        mapFeatureGuid: 'guid-l1',
        line: expect.objectContaining({ type: 'LineString' }),
      });
      expect(result[1]).toMatchObject({
        featureGeometryTypeCode: 'line',
        line: expect.objectContaining({ type: 'LineString' }),
      });
      expect(result[1].mapFeatureGuid).not.toBe('guid-l1');
    });

    it('builds one SNCSC feature element per entry when section IDs repeat', async () => {
      const tx = {
        $queryRaw: vi.fn().mockResolvedValue([
          {
            section_id: 'L1',
            purpose_code: 'A',
            map_feature_guid: 'guid-l1-a',
            feature_record_guid: 'record-guid-l1-a',
            feature_business_identifier: 'REC123 SEC L1',
            recreation_resource_type: 'RTE',
            geometry_type_code: 'L',
            geometry_json: JSON.stringify({
              type: 'LineString',
              coordinates: [
                [0, 0],
                [1, 1],
              ],
            }),
          },
          {
            section_id: 'L1',
            purpose_code: 'N',
            map_feature_guid: 'guid-l1-b',
            feature_record_guid: 'record-guid-l1-b',
            feature_business_identifier: 'REC123 SEC L1',
            recreation_resource_type: 'RTE',
            geometry_type_code: 'L',
            geometry_json: JSON.stringify({
              type: 'LineString',
              coordinates: [
                [2, 2],
                [3, 3],
              ],
            }),
          },
        ]),
      };

      const result = await (service as any).buildFeatureRequestElements(
        tx,
        'app-guid-1',
      );

      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({ mapFeatureGuid: 'guid-l1-a' });
      expect(result[1]).toMatchObject({ mapFeatureGuid: 'guid-l1-b' });
      expect(result[0]).toMatchObject({
        line: expect.objectContaining({ type: 'LineString' }),
      });
      expect(result[1]).toMatchObject({
        line: expect.objectContaining({ type: 'LineString' }),
      });
    });

    it('ensures mapFeatureGuid is unique even when stored rows reuse the same guid', async () => {
      const tx = {
        $queryRaw: vi.fn().mockResolvedValue([
          {
            section_id: 'S1',
            purpose_code: 'A',
            map_feature_guid: 'dup-guid',
            feature_record_guid: 'record-guid-s1',
            feature_business_identifier: 'REC123 SEC S1',
            recreation_resource_type: 'RTE',
            geometry_type_code: 'L',
            geometry_json: JSON.stringify({
              type: 'LineString',
              coordinates: [
                [0, 0],
                [1, 1],
              ],
            }),
          },
          {
            section_id: 'S2',
            purpose_code: 'A',
            map_feature_guid: 'dup-guid',
            feature_record_guid: 'record-guid-s2',
            feature_business_identifier: 'REC123 SEC S2',
            recreation_resource_type: 'RTE',
            geometry_type_code: 'L',
            geometry_json: JSON.stringify({
              type: 'LineString',
              coordinates: [
                [2, 2],
                [3, 3],
              ],
            }),
          },
        ]),
      };

      const result = await (service as any).buildFeatureRequestElements(
        tx,
        'app-guid-1',
      );

      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({ mapFeatureGuid: 'dup-guid' });
      expect(result[1].mapFeatureGuid).not.toBe('dup-guid');
      expect(new Set(result.map((item) => item.mapFeatureGuid)).size).toBe(2);
    });

    it('dispatches SNCSC status request and stores returned guid', async () => {
      vi.spyOn(service as any, 'resolveOrgUnitClientInfo').mockResolvedValue({
        client_number: '00133887',
        client_name: 'District Manager',
      });
      vi.spyOn(service as any, 'buildFeatureRequestElements').mockResolvedValue(
        [
          {
            '@type': 'FeatureRequestResource',
            mapFeatureGuid: 'map-guid-1',
            featureRecordGuid: 'feature-guid-1',
            featureGeometryTypeCode: 'polygon',
            mapFeatureTypeCode: 'SIT',
            featureName: 'Campsite',
            sourceSectionId: 'A',
            polygon: { type: 'MultiPolygon', coordinates: [] },
          },
        ],
      );

      await (service as any).dispatchSncscStatusRequest(prismaMock, {
        application_guid: 'app-guid-1',
        submission_id: '1234567',
        tenure_id: 'REC123',
        org_unit_code: 'DND',
        status_request_type_code: 'RPO',
        purpose_code: 'N',
      });

      expect(
        sncscStatusRequestServiceMock.createStatusRequest,
      ).toHaveBeenCalledTimes(1);
      expect(
        sncscStatusRequestServiceMock.createStatusRequest,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          purposeCode: 'N',
          featureRequests: {
            '@type': 'FeatureRequestResources',
            elements: [
              expect.objectContaining({
                featureName: 'Campsite',
                featureBusinessIdentifier: 'REC123',
                featurePurposeCode: 'N',
              }),
            ],
          },
        }),
      );
      expect(
        prismaMock.recreation_spatial_submission.update,
      ).toHaveBeenCalledWith({
        where: { application_guid: 'app-guid-1' },
        data: {
          status_request_guid: 'status-request-guid',
          updated_by: 'system',
        },
      });
    });

    it('dispatches SNCSC status request with feature business identifier for amend purpose', async () => {
      vi.spyOn(service as any, 'resolveOrgUnitClientInfo').mockResolvedValue({
        client_number: '00133887',
        client_name: 'District Manager',
      });
      vi.spyOn(service as any, 'buildFeatureRequestElements').mockResolvedValue(
        [
          {
            '@type': 'FeatureRequestResource',
            mapFeatureGuid: 'map-guid-1',
            featureRecordGuid: 'feature-guid-1',
            featureGeometryTypeCode: 'polygon',
            mapFeatureTypeCode: 'SIT',
            featureName: 'Campsite',
            sourceSectionId: 'A',
            polygon: { type: 'MultiPolygon', coordinates: [] },
          },
        ],
      );

      await (service as any).dispatchSncscStatusRequest(prismaMock, {
        application_guid: 'app-guid-1',
        submission_id: '1234567',
        tenure_id: 'REC123',
        org_unit_code: 'DND',
        status_request_type_code: 'RPO',
        purpose_code: 'A',
      });

      const payloadArg =
        sncscStatusRequestServiceMock.createStatusRequest.mock.calls[0]?.[0];
      const firstElement = payloadArg?.featureRequests?.elements?.[0];

      expect(firstElement).toMatchObject({
        featureBusinessIdentifier: 'REC123',
        featurePurposeCode: 'A',
      });
    });

    it('dispatches SNCSC status request omitting featureBusinessIdentifier for linear feature without sectionId or explicit identifier', async () => {
      vi.spyOn(service as any, 'resolveOrgUnitClientInfo').mockResolvedValue({
        client_number: '00133887',
        client_name: 'District Manager',
      });
      vi.spyOn(service as any, 'buildFeatureRequestElements').mockResolvedValue(
        [
          {
            '@type': 'FeatureRequestResource',
            mapFeatureGuid: 'map-guid-no-sec',
            featureRecordGuid: 'feature-guid-no-sec',
            featureGeometryTypeCode: 'line',
            mapFeatureTypeCode: 'RTR',
            featureName: 'Trail',
            sourceSectionId: undefined,
            sourcePurposeCode: 'INVALID' as any,
            sourceFeatureBusinessIdentifier: null,
            line: { type: 'LineString', coordinates: [] },
          },
        ],
      );

      await (service as any).dispatchSncscStatusRequest(prismaMock, {
        application_guid: 'app-guid-1',
        submission_id: '1234567',
        tenure_id: 'REC123',
        org_unit_code: 'DND',
        status_request_type_code: 'RL',
        purpose_code: 'A',
      });

      const payloadArg =
        sncscStatusRequestServiceMock.createStatusRequest.mock.calls[0]?.[0];
      const firstElement = payloadArg?.featureRequests?.elements?.[0];
      expect(firstElement.featureBusinessIdentifier).toBeUndefined();
      expect(firstElement.featurePurposeCode).toBe('A');
    });

    it('dispatches SNCSC status request with only active per-feature purpose codes for mixed actions', async () => {
      vi.spyOn(service as any, 'resolveOrgUnitClientInfo').mockResolvedValue({
        client_number: '00133887',
        client_name: 'District Manager',
      });
      vi.spyOn(service as any, 'buildFeatureRequestElements').mockResolvedValue(
        [
          {
            '@type': 'FeatureRequestResource',
            mapFeatureGuid: 'map-guid-1',
            featureRecordGuid: 'feature-guid-1',
            featureGeometryTypeCode: 'line',
            mapFeatureTypeCode: 'RTR',
            featureName: 'Recreation trail reserve',
            sourceSectionId: '20566',
            sourcePurposeCode: 'N',
            line: { type: 'LineString', coordinates: [] },
          },
          {
            '@type': 'FeatureRequestResource',
            mapFeatureGuid: 'map-guid-2',
            featureRecordGuid: 'feature-guid-2',
            featureGeometryTypeCode: 'line',
            mapFeatureTypeCode: 'RTR',
            featureName: 'Recreation trail reserve',
            sourceSectionId: '12',
            sourcePurposeCode: 'R',
            line: { type: 'LineString', coordinates: [] },
          },
        ],
      );

      await (service as any).dispatchSncscStatusRequest(prismaMock, {
        application_guid: 'app-guid-1',
        submission_id: '1234567',
        tenure_id: 'REC123',
        org_unit_code: 'DND',
        status_request_type_code: 'RL',
        purpose_code: 'A',
      });

      const payloadArg =
        sncscStatusRequestServiceMock.createStatusRequest.mock.calls[0]?.[0];
      expect(payloadArg?.featureRequests?.elements).toEqual([
        expect.objectContaining({
          featureBusinessIdentifier: 'REC123 SEC 20566',
          featurePurposeCode: 'N',
        }),
      ]);
    });

    it('coerces submission purpose to A and omits retired-only features from SNCSC payload', async () => {
      vi.spyOn(service as any, 'resolveOrgUnitClientInfo').mockResolvedValue({
        client_number: '00133887',
        client_name: 'District Manager',
      });
      vi.spyOn(service as any, 'buildFeatureRequestElements').mockResolvedValue(
        [
          {
            '@type': 'FeatureRequestResource',
            mapFeatureGuid: 'map-guid-retired',
            featureRecordGuid: 'feature-guid-retired',
            featureGeometryTypeCode: 'line',
            mapFeatureTypeCode: 'RTR',
            featureName: 'Recreation trail reserve',
            sourceSectionId: '12',
            sourcePurposeCode: 'R',
            line: { type: 'LineString', coordinates: [] },
          },
        ],
      );

      await (service as any).dispatchSncscStatusRequest(prismaMock, {
        application_guid: 'app-guid-r-only',
        submission_id: '7654321',
        tenure_id: 'REC123',
        org_unit_code: 'DND',
        status_request_type_code: 'RL',
        purpose_code: 'R',
      });

      const payloadArg =
        sncscStatusRequestServiceMock.createStatusRequest.mock.calls.at(
          -1,
        )?.[0];
      expect(payloadArg?.purposeCode).toBe('A');
      expect(payloadArg?.featureRequests?.elements).toEqual([]);
    });

    it('logs warning when SNCSC returns no status request guid', async () => {
      vi.spyOn(service as any, 'resolveOrgUnitClientInfo').mockResolvedValue({
        client_number: '00133887',
        client_name: 'District Manager',
      });
      vi.spyOn(service as any, 'buildFeatureRequestElements').mockResolvedValue(
        [],
      );
      sncscStatusRequestServiceMock.createStatusRequest.mockResolvedValueOnce(
        null,
      );
      const warnSpy = vi
        .spyOn((service as any).logger, 'warn')
        .mockImplementation(() => undefined);

      await (service as any).dispatchSncscStatusRequest(prismaMock, {
        application_guid: 'app-guid-1',
        submission_id: '1234567',
        tenure_id: 'REC123',
        org_unit_code: 'DND',
        status_request_type_code: 'RPO',
        purpose_code: 'A',
      });

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('did not include a status request guid'),
      );
      expect(
        prismaMock.recreation_spatial_submission.update,
      ).not.toHaveBeenCalled();
    });

    it('logs and rethrows when SNCSC request fails (Error and non-Error)', async () => {
      vi.spyOn(service as any, 'resolveOrgUnitClientInfo').mockResolvedValue({
        client_number: '00133887',
        client_name: 'District Manager',
      });
      vi.spyOn(service as any, 'buildFeatureRequestElements').mockResolvedValue(
        [],
      );
      const dispatchError = new Error('SNCSC unavailable');
      sncscStatusRequestServiceMock.createStatusRequest.mockRejectedValueOnce(
        dispatchError,
      );
      const errorSpy = vi
        .spyOn((service as any).logger, 'error')
        .mockImplementation(() => undefined);

      await expect(
        (service as any).dispatchSncscStatusRequest(prismaMock, {
          application_guid: 'app-guid-1',
          submission_id: '1234567',
          tenure_id: 'REC123',
          org_unit_code: 'DND',
          status_request_type_code: 'RPO',
          purpose_code: 'A',
        }),
      ).rejects.toThrow('SNCSC unavailable');

      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('SNCSC status request dispatch failed'),
        expect.any(String),
      );

      sncscStatusRequestServiceMock.createStatusRequest.mockRejectedValueOnce(
        'string failure',
      );
      await expect(
        (service as any).dispatchSncscStatusRequest(prismaMock, {
          application_guid: 'app-guid-1',
          submission_id: '1234567',
          tenure_id: 'REC123',
          org_unit_code: 'DND',
          status_request_type_code: 'RPO',
          purpose_code: 'A',
        }),
      ).rejects.toBe('string failure');
    });

    it('creates a spatial submission when org unit code is provided', async () => {
      const tx = {
        natural_resource_org_unit: {
          findUnique: vi.fn(),
        },
        recreation_spatial_submission: {
          create: vi.fn().mockResolvedValue({
            application_guid: 'app-guid-1',
            submission_id: '1234567',
            tenure_id: 'REC123',
            org_unit_code: 'DND',
            status_request_type_code: 'RPO',
            purpose_code: 'N',
          }),
        },
      };

      const created = await (service as any).createSpatialSubmission(tx, {
        rec_resource_id: 'REC123',
        statusRequestTypeCode: 'RPO',
        purposeCode: 'N',
        recreationTypeCode: 'SIT',
        submittedBy: 'idir\\tester',
        orgUnitCode: ' DND ',
      });

      expect(created).toMatchObject({
        application_guid: 'app-guid-1',
        org_unit_code: 'DND',
      });
      expect(tx.recreation_spatial_submission.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenure_id: 'REC123',
            org_unit_code: 'DND',
            status_request_type_code: 'RPO',
            purpose_code: 'N',
          }),
        }),
      );
    });

    it('falls back to latest submission org unit code when natural unit is missing', async () => {
      const tx = {
        natural_resource_org_unit: {
          findUnique: vi.fn().mockResolvedValue(null),
        },
        recreation_spatial_submission: {
          findFirst: vi.fn().mockResolvedValue({ org_unit_code: 'DCC' }),
          create: vi.fn().mockResolvedValue({
            application_guid: 'app-guid-2',
            submission_id: '7654321',
            tenure_id: 'REC999',
            org_unit_code: 'DCC',
            status_request_type_code: 'RL',
            purpose_code: 'A',
          }),
        },
      };

      const created = await (service as any).createSpatialSubmission(tx, {
        rec_resource_id: 'REC999',
        statusRequestTypeCode: 'RL',
        purposeCode: 'A',
        recreationTypeCode: 'RTE',
        submittedBy: 'idir\\tester',
      });

      expect(created).toMatchObject({
        application_guid: 'app-guid-2',
        org_unit_code: 'DCC',
      });
      expect(tx.recreation_spatial_submission.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { tenure_id: 'REC999' },
        }),
      );
      expect(tx.recreation_spatial_submission.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            org_unit_code: 'DCC',
            purpose_code: 'A',
          }),
        }),
      );
    });

    it('returns null when org unit code cannot be resolved', async () => {
      const tx = {
        natural_resource_org_unit: {
          findUnique: vi.fn().mockResolvedValue(null),
        },
        recreation_spatial_submission: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn(),
        },
      };

      await expect(
        (service as any).createSpatialSubmission(tx, {
          rec_resource_id: 'REC-NO-ORG',
          statusRequestTypeCode: 'RPO',
          purposeCode: 'N',
        }),
      ).resolves.toBeNull();
      expect(tx.recreation_spatial_submission.create).not.toHaveBeenCalled();
    });

    it('returns null when recreation_spatial_submission.create is unavailable', async () => {
      const tx = {
        natural_resource_org_unit: {
          findUnique: vi.fn().mockResolvedValue({ org_unit_code: 'DND' }),
        },
        recreation_spatial_submission: {},
      };

      await expect(
        (service as any).createSpatialSubmission(tx, {
          rec_resource_id: 'REC123',
          statusRequestTypeCode: 'RPO',
          purposeCode: 'N',
        }),
      ).resolves.toBeNull();
    });

    it('validates SNCSC payload @type structure', () => {
      const validPayload = {
        '@type': 'StatusRequestResource',
        featureRequests: {
          '@type': 'FeatureRequestResources',
          elements: [{ '@type': 'FeatureRequestResource' }],
        },
      };

      expect(() =>
        (service as any).validateSncscPayloadTypes(validPayload),
      ).not.toThrow();

      expect(() =>
        (service as any).validateSncscPayloadTypes({
          featureRequests: validPayload.featureRequests,
        }),
      ).toThrow(/StatusRequestResource/);
    });

    it('throws when SNCSC payload misses featureRequests object', () => {
      expect(() =>
        (service as any).validateSncscPayloadTypes({
          '@type': 'StatusRequestResource',
        }),
      ).toThrow(/missing featureRequests/);
    });

    it('throws when SNCSC payload featureRequests @type is invalid', () => {
      expect(() =>
        (service as any).validateSncscPayloadTypes({
          '@type': 'StatusRequestResource',
          featureRequests: {
            '@type': 'WrongType',
            elements: [],
          },
        }),
      ).toThrow(/FeatureRequestResources/);
    });

    it('throws when SNCSC payload featureRequests.elements is not an array', () => {
      expect(() =>
        (service as any).validateSncscPayloadTypes({
          '@type': 'StatusRequestResource',
          featureRequests: {
            '@type': 'FeatureRequestResources',
            elements: 'bad',
          },
        }),
      ).toThrow(/must be an array/);
    });

    it('throws when SNCSC payload featureRequests.elements item misses @type', () => {
      expect(() =>
        (service as any).validateSncscPayloadTypes({
          '@type': 'StatusRequestResource',
          featureRequests: {
            '@type': 'FeatureRequestResources',
            elements: [{}],
          },
        }),
      ).toThrow(/FeatureRequestResource/);
    });

    it('classifies submission id conflict only for Prisma P2002 submission_id violations', () => {
      expect(
        (service as any).isSubmissionIdUniqueConflict(new Error('x')),
      ).toBe(false);
      expect(
        (service as any).isSubmissionIdUniqueConflict(
          makeKnownRequestError('P2025', ['submission_id']),
        ),
      ).toBe(false);
      expect(
        (service as any).isSubmissionIdUniqueConflict(
          makeKnownRequestError('P2002', ['another_field']),
        ),
      ).toBe(false);
      expect(
        (service as any).isSubmissionIdUniqueConflict(
          makeKnownRequestError('P2002', ['submission_id']),
        ),
      ).toBe(true);
      expect(
        (service as any).isSubmissionIdUniqueConflict(
          makeKnownRequestError(
            'P2002',
            'recreation_spatial_submission.submission_id',
          ),
        ),
      ).toBe(true);
    });

    it('retries submission create on unique submission_id conflicts and succeeds', async () => {
      const tx = {
        recreation_spatial_submission: {
          create: vi
            .fn()
            .mockRejectedValueOnce(
              makeKnownRequestError('P2002', ['submission_id']),
            )
            .mockResolvedValueOnce({
              application_guid: 'app-guid-3',
              submission_id: '1234567',
              tenure_id: 'REC123',
              org_unit_code: 'DND',
              status_request_type_code: 'RPO',
              purpose_code: 'A',
            }),
        },
      };

      const result = await (service as any).createSpatialSubmission(tx, {
        rec_resource_id: 'REC123',
        statusRequestTypeCode: 'RPO',
        purposeCode: 'A',
        orgUnitCode: 'DND',
      });

      expect(result?.application_guid).toBe('app-guid-3');
      expect(tx.recreation_spatial_submission.create).toHaveBeenCalledTimes(2);
    });

    it('throws ConflictException when unique submission id cannot be generated after max retries', async () => {
      const tx = {
        recreation_spatial_submission: {
          create: vi
            .fn()
            .mockRejectedValue(
              makeKnownRequestError('P2002', ['submission_id']),
            ),
        },
      };

      await expect(
        (service as any).createSpatialSubmission(tx, {
          rec_resource_id: 'REC123',
          statusRequestTypeCode: 'RPO',
          purposeCode: 'A',
          orgUnitCode: 'DND',
        }),
      ).rejects.toThrow(ConflictException);
      expect(tx.recreation_spatial_submission.create).toHaveBeenCalledTimes(10);
    });

    it('returns null purpose code for no update work and derives RL for linear entries', () => {
      expect((service as any).derivePurposeCodeForUpdate(0, 0, 0)).toBeNull();
      expect(
        (service as any).deriveStatusRequestTypeCode([
          { sectionId: 'L1', geometryTypeCode: 'L', geometry: {} },
        ]),
      ).toBe('RL');
    });

    it('keeps non-linear geometry untouched for SNCSC line conversion fallback', () => {
      const geometry = { type: 'Polygon', coordinates: [] };
      expect((service as any).toSncscLineStrings(geometry)).toEqual([geometry]);
    });

    it('normalizes line source metrics when FEATURE_LE appears to be metres', () => {
      const normalized = (service as any).flattenFeatures([
        {
          section_id: 'Linear-1',
          geometry: {
            type: 'LineString',
            coordinates: [
              [0, 0],
              [1, 1],
            ],
          },
          properties: {
            FEATURE_LE: 2000,
          },
        },
      ]);

      expect(normalized[0]?.sourceMetrics?.lengthKm).toBe(2);
    });

    it('ignores FEATURE__1 when it mirrors line length in metres', () => {
      const normalized = (service as any).flattenFeatures([
        {
          section_id: 'Linear-2',
          geometry: {
            type: 'LineString',
            coordinates: [
              [0, 0],
              [1, 1],
            ],
          },
          properties: {
            FEATURE_LE: 1.3695,
            FEATURE__1: 1369.5332,
          },
        },
      ]);

      expect(normalized[0]?.sourceMetrics?.rightOfWayM).toBeNull();
    });

    it('returns empty normalized entries when geometry type is missing', () => {
      const normalized = (service as any).flattenFeatures([
        {
          section_id: 'NoType',
          geometry: { coordinates: [] },
        },
      ]);

      expect(normalized).toEqual([]);
    });

    it('prefers metre-normalized length when source metrics indicate FEATURE_LE is metres, or km when closer to areaHa', () => {
      const normalized = (service as any).flattenFeatures([
        {
          section_id: 'Linear-3',
          geometry: {
            type: 'LineString',
            coordinates: [
              [0, 0],
              [1, 1],
            ],
          },
          properties: {
            FEATURE_LE: 2000,
            FEATURE__1: 20,
            FEATURE_AR: 4,
          },
        },
        {
          section_id: 'Linear-Km-Closer',
          geometry: {
            type: 'LineString',
            coordinates: [
              [0, 0],
              [1, 1],
            ],
          },
          properties: {
            FEATURE_LE: 2,
            FEATURE__1: 20,
            FEATURE_AR: 4,
          },
        },
      ]);

      expect(normalized[0]?.sourceMetrics?.lengthKm).toBe(2);
      expect(normalized[0]?.sourceMetrics?.rightOfWayM).toBe(20);
      expect(normalized[0]?.sourceMetrics?.areaHa).toBe(4);
      expect(normalized[1]?.sourceMetrics?.lengthKm).toBe(2);
    });

    it('does not map polygon FEATURE_LE into stored line length metrics', () => {
      const normalized = (service as any).flattenFeatures([
        {
          section_id: 'Poly-1',
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 1],
                [0, 0],
              ],
            ],
          },
          properties: {
            FEATURE_AR: 10000,
            FEATURE_PE: 4,
            FEATURE_LE: 999,
          },
        },
      ]);

      expect(normalized[0]?.sourceMetrics?.areaHa).toBe(10000);
      expect(normalized[0]?.sourceMetrics?.perimeterKm).toBe(4);
      expect(normalized[0]?.sourceMetrics?.lengthKm).toBeNull();
    });

    it('builds feature metric SQL using spatial right-of-way only for line area derivation', () => {
      const metricSql = (service as any).buildFeatureMetricColumnsSql();
      const sqlText = Array.isArray((metricSql as any)?.strings)
        ? (metricSql as any).strings.join(' ')
        : String(metricSql);

      expect(sqlText).toContain('normalized.source_area_ha');
      expect(sqlText).toContain('normalized.source_right_of_way_m IS NOT NULL');
      expect(sqlText).not.toContain('normalized.resource_right_of_way_m');
      expect(sqlText).not.toContain('0::numeric');
      expect(sqlText).toContain(
        'public.ST_Length(normalized.geom_3005) / 1000',
      );
    });

    it('keeps FEATURE__1 when it does not mirror the line length value', () => {
      const normalized = (service as any).flattenFeatures([
        {
          section_id: 'Linear-4',
          geometry: {
            type: 'LineString',
            coordinates: [
              [0, 0],
              [1, 1],
            ],
          },
          properties: {
            FEATURE_LE: 1.25,
            FEATURE__1: 30,
          },
        },
      ]);

      expect(normalized[0]?.sourceMetrics?.rightOfWayM).toBe(30);
    });

    it('handles non-finite numeric property values and non-array MultiLineString coordinates', () => {
      const normalized = (service as any).flattenFeatures([
        {
          section_id: 'MultiLine-NotArray',
          geometry: {
            type: 'MultiLineString',
            coordinates: null,
          },
          properties: {
            FEATURE_AR: 'not-a-number',
            FEATURE_LE: Infinity,
          },
        },
        {
          section_id: 'MultiLine-Single',
          geometry: {
            type: 'MultiLineString',
            coordinates: [
              [
                [0, 0],
                [1, 1],
              ],
            ],
          },
        },
      ]);

      expect(normalized).toHaveLength(1);
      expect(normalized[0]?.sectionId).toBe('MultiLine-Single');
    });

    it('returns a single empty LineString for SNCSC MultiLineString payloads with no coordinates or non-array coordinates', () => {
      expect(
        (service as any).toSncscLineStrings({
          type: 'MultiLineString',
          coordinates: [],
        }),
      ).toEqual([{ type: 'LineString', coordinates: [] }]);

      expect(
        (service as any).toSncscLineStrings({
          type: 'MultiLineString',
          coordinates: 'invalid',
        }),
      ).toEqual([{ type: 'LineString', coordinates: [] }]);
    });

    it('allows matching geometry payloads to normalize into entries', () => {
      const normalized = (service as any).flattenFeatures([
        {
          section_id: 'S-1',
          geometry: {
            type: 'LineString',
            coordinates: [
              [10, 10],
              [11, 11],
            ],
          },
        },
        {
          section_id: 'S-2',
          geometry: {
            type: 'LineString',
            coordinates: [
              [10, 10],
              [11, 11],
            ],
          },
        },
      ]);

      expect(normalized).toHaveLength(2);
      expect(normalized[0]?.geometry).toEqual(normalized[1]?.geometry);
    });

    it('throws when polygon resolution finds multiple current rows', async () => {
      const tx = {
        $queryRaw: vi.fn().mockResolvedValue([
          { rmf_skey: 1, amendment_id: 1 },
          { rmf_skey: 2, amendment_id: 1 },
        ]),
      };

      await expect(
        (service as any).resolveCurrentMapFeatureForEntry(tx, 'REC123', {
          sectionId: 'ignored',
          geometryTypeCode: 'P',
          geometry: { type: 'MultiPolygon', coordinates: [] },
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('handles null query results in resolveCurrentMapFeatureForEntry and getNextRmfSkey', async () => {
      const tx = {
        $queryRaw: vi.fn().mockResolvedValue(null),
      };

      await expect(
        (service as any).resolveCurrentMapFeatureForEntry(tx, 'REC123', {
          sectionId: 'ignored',
          geometryTypeCode: 'P',
          geometry: { type: 'MultiPolygon', coordinates: [] },
        }),
      ).resolves.toBeNull();

      await expect(
        (service as any).resolveCurrentMapFeatureForEntry(tx, 'REC123', {
          sectionId: 'L1',
          geometryTypeCode: 'L',
          geometry: { type: 'LineString', coordinates: [] },
        }),
      ).resolves.toBeNull();

      await expect((service as any).getNextRmfSkey(tx)).resolves.toBe(1);
    });

    it('rethrows non-unique errors while creating a spatial submission', async () => {
      const tx = {
        recreation_spatial_submission: {
          create: vi.fn().mockRejectedValue(new Error('db unavailable')),
        },
      };

      await expect(
        (service as any).createSpatialSubmission(tx, {
          rec_resource_id: 'REC123',
          statusRequestTypeCode: 'RPO',
          purposeCode: 'N',
          orgUnitCode: 'DND',
        }),
      ).rejects.toThrow('db unavailable');
    });

    it('skips persistSpatialSubmissionMapFeatures when tx lacks raw query methods and persists entries with default/blank sectionId', async () => {
      const warnSpy = vi
        .spyOn((service as any).logger, 'warn')
        .mockImplementation(() => undefined);

      await (service as any).persistSpatialSubmissionMapFeatures(
        {},
        {
          applicationGuid: 'app-guid-1',
          recResourceId: 'REC123',
          recreationTypeCode: 'RTR',
          submittedBy: 'tester',
          entries: [],
        },
      );
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('Skipping submission map feature persistence'),
      );

      const tx = {
        $queryRaw: vi.fn(),
        $executeRaw: vi.fn().mockResolvedValue(1),
      };

      await (service as any).persistSpatialSubmissionMapFeatures(tx, {
        applicationGuid: 'app-guid-1',
        recResourceId: 'REC123',
        recreationTypeCode: 'RTR',
        submittedBy: 'tester',
        entries: [
          {
            geometry: { type: 'LineString', coordinates: [] },
            geometryTypeCode: 'L',
            sectionId: '   ',
            purposeCode: undefined as any,
            rmfSkey: 1,
            amendmentId: 0,
            mapFeatureGuid: 'm1',
            featureRecordGuid: 'f1',
          },
          {
            geometry: { type: 'MultiPolygon', coordinates: [] },
            geometryTypeCode: 'P',
            sectionId: '1',
            purposeCode: 'R',
            rmfSkey: 2,
            amendmentId: 1,
            mapFeatureGuid: 'm2',
            featureRecordGuid: 'f2',
          },
        ],
      });

      expect(tx.$executeRaw).toHaveBeenCalledTimes(2);
    });

    it('copies existing geometry to a new map feature via copyExistingGeometryToNewMapFeature', async () => {
      const tx = {
        $executeRaw: vi.fn().mockResolvedValue(1),
      };

      await (service as any).copyExistingGeometryToNewMapFeature(tx, 10, 20);
      expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    });

    it('counts geometry vertices for non-array and nested coordinates and logs flattened features without geometry type', () => {
      expect((service as any).countGeometryVertices(null)).toBe(0);
      expect(
        (service as any).countGeometryVertices([
          [
            [0, 0],
            [1, 1],
          ],
        ]),
      ).toBe(2);

      const logSpy = vi
        .spyOn((service as any).logger, 'log')
        .mockImplementation(() => undefined);

      (service as any).logFlattenedFeatures('REC123', 'new', [
        {
          sectionId: 'S1',
          geometryTypeCode: 'L',
          geometry: {},
        },
      ]);

      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('geometry_type=UNKNOWN, vertex_count=0'),
      );
    });

    it('auto-approves retire-only submission rows for both polygon (null section_id) and linear sections', async () => {
      const tx = {
        $queryRaw: vi.fn().mockResolvedValue([
          {
            rssmf_skey: BigInt(1),
            rec_resource_id: 'REC123',
            section_id: null,
            rmf_skey: 100,
            purpose_code: 'R',
          },
          {
            rssmf_skey: BigInt(2),
            rec_resource_id: 'REC123',
            section_id: 'SEC-1',
            rmf_skey: 101,
            purpose_code: 'R',
          },
          {
            rssmf_skey: BigInt(3),
            rec_resource_id: 'REC123',
            section_id: 'SEC-2',
            rmf_skey: null,
            purpose_code: 'R',
          },
        ]),
        $executeRaw: vi.fn().mockResolvedValue(1),
        recreation_spatial_submission: {
          update: vi.fn().mockResolvedValue({}),
        },
      };

      await (service as any).autoApproveRetireOnlySubmission(
        tx,
        {
          application_guid: 'app-guid-ret',
          submission_id: '1111111',
          tenure_id: 'REC123',
          org_unit_code: 'DND',
          status_request_type_code: 'RL',
          purpose_code: 'A',
        },
        null,
      );

      // 3 updates per valid rmf_skey (2 valid rows * 3 = 6)
      expect(tx.$executeRaw).toHaveBeenCalledTimes(6);
      expect(tx.recreation_spatial_submission.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { application_guid: 'app-guid-ret' },
          data: expect.objectContaining({
            status: 'APP',
            decision: 'APPROVE',
            adjudicated_by: 'system',
          }),
        }),
      );
    });

    it('handles autoApproveRetireOnlySubmission when tx.$queryRaw is unavailable', async () => {
      const tx = {
        recreation_spatial_submission: {
          update: vi.fn().mockResolvedValue({}),
        },
      };

      await (service as any).autoApproveRetireOnlySubmission(
        tx,
        {
          application_guid: 'app-guid-ret-2',
          submission_id: '2222222',
          tenure_id: 'REC123',
          org_unit_code: 'DND',
          status_request_type_code: 'RL',
          purpose_code: 'A',
        },
        'idir\\approver',
      );

      expect(tx.recreation_spatial_submission.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            adjudicated_by: 'idir\\approver',
          }),
        }),
      );
    });
  });

  describe('updateMapFeaturesFromValidatedFile', () => {
    it('amends an existing linear feature from newFeatures when section already exists', async () => {
      prismaMock.$queryRaw
        .mockResolvedValueOnce([{ rmf_skey: 77 }])
        .mockResolvedValueOnce([{ max_rmf_skey: 10 }])
        .mockResolvedValueOnce([{ next: 3 }])
        .mockResolvedValueOnce([{ rmf_skey: 77, amendment_id: 2 }]);
      prismaMock.recreation_map_feature.findMany.mockResolvedValueOnce([
        { section_id: 'Trail-1', rmf_skey: 77, amendment_id: 2 },
      ]);
      prismaMock.natural_resource_org_unit.findUnique.mockResolvedValueOnce({
        org_unit_code: 'DND',
      });
      prismaMock.recreation_spatial_submission = {
        create: vi.fn().mockResolvedValue({
          application_guid: 'app-guid-1',
          submission_id: '7654321',
          tenure_id: 'REC123',
          org_unit_code: 'DND',
          status_request_type_code: 'RL',
          purpose_code: 'A',
        }),
        findFirst: vi.fn().mockResolvedValue({ application_guid: 'baseline' }),
        update: vi.fn(),
      };

      vi.spyOn(service as any, 'resolveOrgUnitClientInfo').mockResolvedValue({
        client_number: '00133887',
        client_name: 'District Manager',
      });
      vi.spyOn(service as any, 'buildFeatureRequestElements').mockResolvedValue(
        [],
      );

      const insertSpy = vi.spyOn(service as any, 'insertMapFeatureAndGeometry');

      await service.updateMapFeaturesFromValidatedFile('REC123', {
        newFeatures: [
          {
            section_id: 'Trail-1',
            geometry: {
              type: 'LineString',
              coordinates: [
                [0, 0],
                [1, 1],
              ],
            },
          },
        ],
      } as any);

      expect(insertSpy).toHaveBeenCalledTimes(1);
      expect(insertSpy.mock.calls[0]?.[0]).toBe(11);
      expect(insertSpy.mock.calls[0]?.[8]).toMatchObject({
        amendmentId: 3,
        currentInd: 'N',
      });
    });

    it('throws BadRequestException when submitting amended or retired features without an approved baseline submission', async () => {
      prismaMock.$queryRaw
        .mockResolvedValueOnce([{ rmf_skey: 77 }])
        .mockResolvedValueOnce([{ max_rmf_skey: 10 }])
        .mockResolvedValueOnce([{ next: 1 }])
        .mockResolvedValueOnce([{ rmf_skey: 77, amendment_id: 0 }]);
      prismaMock.recreation_spatial_submission.findFirst.mockResolvedValueOnce(
        null,
      );

      await expect(
        service.updateMapFeaturesFromValidatedFile('REC123', {
          amendedFeatures: [
            {
              section_id: 'Trail-1',
              geometry: {
                type: 'LineString',
                coordinates: [
                  [0, 0],
                  [1, 1],
                ],
              },
            },
          ],
        } as any),
      ).rejects.toThrow(/without an approved baseline submission/i);
    });

    it('handles null query results for active map features and logs warning when auto Exhibit A generation fails on update (non-Error)', async () => {
      prismaMock.$queryRaw
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce([{ max_rmf_skey: 0 }])
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce([]);
      prismaMock.recreation_spatial_submission.findFirst.mockResolvedValueOnce(
        null,
      );
      vi.spyOn(service as any, 'createSpatialSubmission').mockResolvedValue({
        application_guid: 'app-guid-upd-fail',
        submission_id: '1234567',
        tenure_id: 'REC123',
        org_unit_code: 'DND',
        status_request_type_code: 'RL',
        purpose_code: 'N',
      });
      vi.spyOn(
        service as any,
        'persistSpatialSubmissionMapFeatures',
      ).mockResolvedValue(undefined);
      vi.spyOn(service as any, 'dispatchSncscStatusRequest').mockResolvedValue(
        undefined,
      );
      exhibitAServiceMock.autoGenerateForApplicationGuid.mockRejectedValueOnce(
        'non-error-failure',
      );
      const warnSpy = vi
        .spyOn((service as any).logger, 'warn')
        .mockImplementation(() => undefined);

      await service.updateMapFeaturesFromValidatedFile('REC123', {
        newFeatures: [
          {
            section_id: 'Trail-New',
            geometry: {
              type: 'LineString',
              coordinates: [
                [0, 0],
                [1, 1],
              ],
            },
          },
        ],
      } as any);

      await Promise.resolve();

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining(
          'Automatic Exhibit A generation failed for application_guid=app-guid-upd-fail: unknown error',
        ),
      );
    });

    it('allows identical new and retired geometries even when section ids differ', async () => {
      prismaMock.$queryRaw.mockResolvedValueOnce([{ rmf_skey: 77 }]);
      prismaMock.recreation_spatial_submission.findFirst.mockResolvedValueOnce({
        application_guid: 'baseline-guid',
      });

      vi.spyOn(service as any, 'getNextRmfSkey').mockResolvedValue(10);
      vi.spyOn(
        service as any,
        'getNextSubmissionAmendmentId',
      ).mockResolvedValue(2);
      vi.spyOn(
        service as any,
        'resolveCurrentMapFeatureForEntry',
      ).mockResolvedValue({
        rmf_skey: 77,
        amendment_id: 1,
      });
      vi.spyOn(service as any, 'insertMapFeatureAndGeometry')
        .mockResolvedValueOnce({
          rmfSkey: 11,
          amendmentId: 2,
          mapFeatureGuid: 'map-guid-new',
          featureRecordGuid: 'feature-guid-new',
        })
        .mockResolvedValueOnce({
          rmfSkey: 12,
          amendmentId: 2,
          mapFeatureGuid: 'map-guid-retire',
          featureRecordGuid: 'feature-guid-retire',
        });
      vi.spyOn(service as any, 'createSpatialSubmission').mockResolvedValue({
        application_guid: 'app-guid-1',
        submission_id: '7654321',
        tenure_id: 'REC123',
        org_unit_code: 'DND',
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

      await expect(
        service.updateMapFeaturesFromValidatedFile('REC123', {
          newFeatures: [
            {
              section_id: 'The Johnson',
              geometry: {
                type: 'LineString',
                coordinates: [
                  [10, 10],
                  [11, 11],
                  [12, 12],
                  [13, 13],
                ],
              },
            },
          ],
          retiredFeatures: [
            {
              section_id: '13',
              geometry: {
                type: 'LineString',
                coordinates: [
                  [10, 10],
                  [11, 11],
                  [12, 12],
                  [13, 13],
                ],
              },
            },
          ],
        } as any),
      ).resolves.toBeUndefined();

      expect(dispatchSpy).toHaveBeenCalledTimes(1);
    });

    it('auto-approves retire-only submissions and skips SNCSC dispatch', async () => {
      prismaMock.$queryRaw.mockResolvedValueOnce([{ rmf_skey: 101 }]);
      prismaMock.recreation_spatial_submission.findFirst.mockResolvedValueOnce({
        application_guid: 'baseline-guid',
      });

      vi.spyOn(service as any, 'getNextRmfSkey').mockResolvedValue(20);
      vi.spyOn(
        service as any,
        'getNextSubmissionAmendmentId',
      ).mockResolvedValue(4);
      vi.spyOn(
        service as any,
        'resolveCurrentMapFeatureForEntry',
      ).mockResolvedValue({
        rmf_skey: 101,
        amendment_id: 2,
      });
      vi.spyOn(service as any, 'insertMapFeatureAndGeometry').mockResolvedValue(
        {
          rmfSkey: 21,
          amendmentId: 4,
          mapFeatureGuid: 'map-guid-retire-only',
          featureRecordGuid: 'feature-guid-retire-only',
        },
      );
      vi.spyOn(service as any, 'createSpatialSubmission').mockResolvedValue({
        application_guid: 'app-guid-2',
        submission_id: '9876543',
        tenure_id: 'REC123',
        org_unit_code: 'DND',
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
        service.updateMapFeaturesFromValidatedFile('REC123', {
          newFeatures: [],
          amendedFeatures: [],
          retiredFeatures: [
            {
              section_id: 'R-1',
              geometry: {
                type: 'LineString',
                coordinates: [
                  [1, 1],
                  [2, 2],
                ],
              },
            },
          ],
          submitted_by: 'idir\\tester',
        } as any),
      ).resolves.toBeUndefined();

      expect(autoApproveSpy).toHaveBeenCalledTimes(1);
      expect(dispatchSpy).not.toHaveBeenCalled();
    });
  });

  describe('updateGeospatialData', () => {
    it('executes updateMapFeaturesFromValidatedFile successfully', async () => {
      prismaMock.recreation_spatial_submission.findFirst.mockResolvedValueOnce({
        application_guid: 'approved-baseline-guid',
      });

      prismaMock.$queryRaw
        .mockResolvedValueOnce([{ rmf_skey: 1 }])
        .mockResolvedValueOnce([{ max_rmf_skey: 10 }])
        .mockResolvedValueOnce([{ next: 2 }])
        .mockResolvedValueOnce([{ rmf_skey: 5, amendment_id: 1 }])
        .mockResolvedValueOnce([{ rmf_skey: 6, amendment_id: 1 }])
        .mockResolvedValueOnce([{ rmf_skey: 7, amendment_id: 1 }]);

      const payload: any = {
        newFeatures: [
          {
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [2, 2],
                  [2, 3],
                  [3, 3],
                  [2, 2],
                ],
              ],
            },
            section_id: 'NewSec',
          },
        ],
        amendedFeatures: [
          {
            geometry: {
              type: 'LineString',
              coordinates: [
                [0, 0],
                [1, 1],
              ],
            },
            section_id: 'AmendedSec',
          },
        ],
        retiredFeatures: [
          {
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [0, 0],
                  [0, 1],
                  [1, 1],
                  [0, 0],
                ],
              ],
            },
            section_id: 'RetiredSec',
          },
        ],
        recreation_type_code: 'SIT',
        submitted_by: 'user@gov.bc.ca',
      };

      await expect(
        service.updateGeospatialData('REC123', payload),
      ).resolves.toBeUndefined();
    });

    it('throws when only part of the UTM triplet is provided', async () => {
      vi.spyOn(
        service as any,
        'updateMapFeaturesFromValidatedFile',
      ).mockResolvedValue(undefined);

      await expect(
        service.updateGeospatialData('REC123', {
          utm_zone: 10,
          utm_easting: 500000,
        } as any),
      ).rejects.toThrow(
        /utm_zone, utm_easting, and utm_northing must be provided together/i,
      );
    });

    it('backfills missing UTM fields from existing geospatial data when partial UTM is provided', async () => {
      vi.spyOn(
        service as any,
        'updateMapFeaturesFromValidatedFile',
      ).mockResolvedValue(undefined);
      vi.spyOn(service, 'findGeospatialDataById').mockResolvedValue({
        rec_resource_id: 'REC123',
        utm_zone: 10,
        utm_easting: 500000,
        utm_northing: 5450000,
      } as any);
      const validateSpy = vi
        .spyOn(service as any, 'validateUtmAgainstFeatureGeometry')
        .mockResolvedValue(undefined);
      const upsertSpy = vi
        .spyOn(service as any, 'upsertSitePointFromUtm')
        .mockResolvedValue(undefined);

      await expect(
        service.updateGeospatialData('REC123', {
          utm_easting: 510000,
        } as any),
      ).resolves.toBeUndefined();

      expect(validateSpy).toHaveBeenCalledWith('REC123', 10, 510000, 5450000);
      expect(upsertSpy).toHaveBeenCalledWith('REC123', 10, 510000, 5450000);

      await expect(
        service.updateGeospatialData('REC123', {
          utm_northing: 5460000,
        } as any),
      ).resolves.toBeUndefined();

      expect(validateSpy).toHaveBeenCalledWith('REC123', 10, 500000, 5460000);
      expect(upsertSpy).toHaveBeenCalledWith('REC123', 10, 500000, 5460000);
    });

    it('validates and upserts site point when complete UTM payload is provided', async () => {
      vi.spyOn(
        service as any,
        'updateMapFeaturesFromValidatedFile',
      ).mockResolvedValue(undefined);
      const validateSpy = vi
        .spyOn(service as any, 'validateUtmAgainstFeatureGeometry')
        .mockResolvedValue(undefined);
      const upsertSpy = vi
        .spyOn(service as any, 'upsertSitePointFromUtm')
        .mockResolvedValue(undefined);

      await expect(
        service.updateGeospatialData('REC123', {
          utm_zone: 10,
          utm_easting: 500000,
          utm_northing: 5450000,
        } as any),
      ).resolves.toBeUndefined();

      expect(validateSpy).toHaveBeenCalledWith('REC123', 10, 500000, 5450000);
      expect(upsertSpy).toHaveBeenCalledWith('REC123', 10, 500000, 5450000);
    });

    it('updates right_of_way when payload includes right_of_way_m', async () => {
      vi.spyOn(
        service as any,
        'updateMapFeaturesFromValidatedFile',
      ).mockResolvedValue(undefined);
      prismaMock.$executeRaw.mockResolvedValueOnce(1);

      await expect(
        service.updateGeospatialData('REC123', {
          right_of_way_m: 12,
        } as any),
      ).resolves.toBeUndefined();

      expect(prismaMock.$executeRaw).toHaveBeenCalledTimes(1);
    });

    it('does not clear right_of_way when amendment payload includes null', async () => {
      vi.spyOn(
        service as any,
        'updateMapFeaturesFromValidatedFile',
      ).mockResolvedValue(undefined);

      await expect(
        service.updateGeospatialData('REC123', {
          right_of_way_m: null,
        } as any),
      ).resolves.toBeUndefined();

      expect(prismaMock.$executeRaw).not.toHaveBeenCalled();
    });
  });

  describe('normalizeGeometryEntry (via createMapFeaturesFromValidatedFile)', () => {
    it('throws BadRequestException for unsupported geometry types', async () => {
      const payload: any = {
        features: [
          {
            geometry: { type: 'UnsupportedType', coordinates: [] },
            section_id: 'BadSec',
          },
        ],
      };

      prismaMock.recreation_resource.findUnique.mockResolvedValueOnce({
        rec_resource_id: 'REC123',
      });
      prismaMock.recreation_map_feature.findFirst.mockResolvedValueOnce(null);

      await expect(
        service.createMapFeaturesFromValidatedFile('REC123', payload),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when all features have unsupported/empty geometry types', async () => {
      const payload: any = {
        features: [
          {
            geometry: { coordinates: [] },
            section_id: 'EmptyGeom',
          },
        ],
      };

      prismaMock.recreation_resource.findUnique.mockResolvedValueOnce({
        rec_resource_id: 'REC123',
      });
      prismaMock.recreation_map_feature.findFirst.mockResolvedValueOnce(null);

      await expect(
        service.createMapFeaturesFromValidatedFile('REC123', payload),
      ).rejects.toThrow(/No supported geometries were found/i);
    });

    it('successfully normalizes MultiPolygon and MultiLineString geometries', async () => {
      const payload: any = {
        features: [
          {
            geometry: { type: 'MultiPolygon', coordinates: [] },
            section_id: 'MP',
          },
          {
            geometry: { type: 'MultiLineString', coordinates: [] },
            section_id: 'MLS',
          },
        ],
        recreation_type_code: 'SIT',
        submitted_by: 'user@gov.bc.ca',
      };

      prismaMock.recreation_resource.findUnique.mockResolvedValueOnce(null);
      prismaMock.recreation_map_feature.findFirst.mockResolvedValueOnce(null);
      prismaMock.$queryRawUnsafe.mockResolvedValueOnce([{ max_rmf_skey: 0 }]);

      await expect(
        service.createMapFeaturesFromValidatedFile('REC123', payload),
      ).resolves.toBeUndefined();

      expect(prismaMock.recreation_resource.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            rec_resource_id: 'REC123',
            rec_status_code: 'PE',
          }),
        }),
      );
    });

    it('persists MultiLineString upload as one LineString feature per section', async () => {
      prismaMock.recreation_resource.findUnique.mockResolvedValueOnce({
        rec_resource_id: 'REC123',
      });
      prismaMock.recreation_map_feature.findFirst.mockResolvedValueOnce(null);
      prismaMock.$queryRawUnsafe.mockResolvedValueOnce([{ max_rmf_skey: 0 }]);
      prismaMock.natural_resource_org_unit.findUnique.mockResolvedValueOnce({
        org_unit_code: 'DND',
      });
      prismaMock.recreation_spatial_submission = {
        create: vi.fn().mockResolvedValue({
          application_guid: 'app-guid-1',
          submission_id: '1234567',
          tenure_id: 'REC123',
          org_unit_code: 'DND',
          status_request_type_code: 'RL',
          purpose_code: 'N',
        }),
        findFirst: vi.fn(),
        update: vi.fn(),
      };
      vi.spyOn(service as any, 'resolveOrgUnitClientInfo').mockResolvedValue({
        client_number: '00133887',
        client_name: 'District Manager',
      });
      vi.spyOn(service as any, 'buildFeatureRequestElements').mockResolvedValue(
        [],
      );

      const insertSpy = vi.spyOn(service as any, 'insertMapFeatureAndGeometry');

      const payload: any = {
        features: [
          {
            section_id: 'Trail-A',
            geometry: {
              type: 'MultiLineString',
              coordinates: [
                [
                  [0, 0],
                  [1, 1],
                ],
                [
                  [2, 2],
                  [3, 3],
                ],
              ],
            },
          },
        ],
      };

      await service.createMapFeaturesFromValidatedFile('REC123', payload);

      expect(insertSpy).toHaveBeenCalledTimes(2);
      expect(insertSpy.mock.calls[0]?.[2]).toBe('Trail-A-1');
      expect(insertSpy.mock.calls[0]?.[5]).toMatchObject({
        type: 'LineString',
        coordinates: [
          [0, 0],
          [1, 1],
        ],
      });
      expect(insertSpy.mock.calls[1]?.[2]).toBe('Trail-A-2');
      expect(insertSpy.mock.calls[1]?.[5]).toMatchObject({
        type: 'LineString',
        coordinates: [
          [2, 2],
          [3, 3],
        ],
      });
    });
  });

  describe('createMapFeaturesFromValidatedFile', () => {
    it('throws BadRequestException when features array is empty or missing', async () => {
      await expect(
        service.createMapFeaturesFromValidatedFile('REC123', {
          features: [],
        } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('creates resource if it does not exist, seeds natural unit, and inserts features', async () => {
      prismaMock.recreation_resource.findUnique.mockResolvedValueOnce(null);
      prismaMock.natural_resource_org_unit.findUnique.mockResolvedValueOnce(
        null,
      );
      prismaMock.natural_resource_org_unit.findFirst.mockResolvedValueOnce({
        org_unit_no: 1,
        org_unit_code: 'DCC',
        org_unit_name: 'Chilliwack',
        location_code: 'LOC',
        org_level_code: 'DIST',
        office_name_code: 'OFF',
        region_no: 1,
        region_code: 'REG',
        district_no: 1,
        district_code: 'DCC',
        effective_date: new Date(),
        expiry_date: null,
      });
      prismaMock.recreation_map_feature.findFirst.mockResolvedValueOnce(null);
      prismaMock.$queryRawUnsafe.mockResolvedValueOnce([{ max_rmf_skey: 5 }]);

      const payload: any = {
        features: [
          {
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [0, 0],
                  [0, 1],
                  [1, 1],
                  [0, 0],
                ],
              ],
            },
          },
        ],
        recreation_district_code: 'RDCC',
        natural_resource_district_code: 'DCC',
        rec_resource_name: 'Test Trail',
        recreation_type_code: 'RTR',
        submitted_by: 'tester',
      };

      await expect(
        service.createMapFeaturesFromValidatedFile('REC123', payload),
      ).resolves.toBeUndefined();
    });

    it('updates existing resource patch fields (including recreation_type_code) and skips natural unit seed if already present', async () => {
      prismaMock.recreation_resource.findUnique.mockResolvedValueOnce({
        rec_resource_id: 'REC123',
        district_code: null,
        name: 'Old Name',
      });
      prismaMock.natural_resource_org_unit.findUnique.mockResolvedValueOnce({
        rec_resource_id: 'REC123',
      });
      prismaMock.recreation_map_feature.findFirst.mockResolvedValueOnce(null);
      prismaMock.$queryRawUnsafe.mockResolvedValueOnce([{ max_rmf_skey: 0 }]);

      const payload: any = {
        features: [
          {
            geometry: {
              type: 'LineString',
              coordinates: [
                [0, 0],
                [1, 1],
              ],
            },
            section_id: 'LineSec',
          },
        ],
        recreation_district_code: 'RDCC',
        natural_resource_district_code: 'DCC',
        rec_resource_name: 'New Name',
        recreation_type_code: 'RTR',
      };

      await expect(
        service.createMapFeaturesFromValidatedFile('REC123', payload),
      ).resolves.toBeUndefined();

      expect(prismaMock.recreation_resource.update).toHaveBeenCalledWith({
        where: { rec_resource_id: 'REC123' },
        data: {
          district_code: 'RDCC',
          name: 'New Name',
          recreation_resource_type: 'RTR',
        },
      });
    });

    it('throws ConflictException if map features already exist for the resource', async () => {
      prismaMock.recreation_resource.findUnique.mockResolvedValueOnce({
        rec_resource_id: 'REC123',
      });
      prismaMock.recreation_map_feature.findFirst.mockResolvedValueOnce({
        rmf_skey: 1,
      });

      const payload: any = {
        features: [
          {
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [0, 0],
                  [0, 1],
                  [1, 1],
                  [0, 0],
                ],
              ],
            },
          },
        ],
      };

      await expect(
        service.createMapFeaturesFromValidatedFile('REC123', payload),
      ).rejects.toThrow(ConflictException);
    });

    it('logs warning when natural resource district template is not found', async () => {
      prismaMock.recreation_resource.findUnique.mockResolvedValueOnce({
        rec_resource_id: 'REC123',
      });
      prismaMock.natural_resource_org_unit.findUnique.mockResolvedValueOnce(
        null,
      );
      prismaMock.natural_resource_org_unit.findFirst.mockResolvedValueOnce(
        null,
      );
      prismaMock.recreation_map_feature.findFirst.mockResolvedValueOnce(null);
      prismaMock.$queryRawUnsafe.mockResolvedValueOnce([{ max_rmf_skey: 0 }]);

      const payload: any = {
        features: [
          {
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [0, 0],
                  [0, 1],
                  [1, 1],
                  [0, 0],
                ],
              ],
            },
          },
        ],
        natural_resource_district_code: 'UNKNOWN',
      };

      await expect(
        service.createMapFeaturesFromValidatedFile('REC123', payload),
      ).resolves.toBeUndefined();
    });

    it('logs warning when async Exhibit A auto-generation fails after create', async () => {
      prismaMock.recreation_resource.findUnique.mockResolvedValueOnce({
        rec_resource_id: 'REC123',
      });
      prismaMock.recreation_map_feature.findFirst.mockResolvedValueOnce(null);
      prismaMock.$queryRawUnsafe.mockResolvedValueOnce([{ max_rmf_skey: 0 }]);
      prismaMock.natural_resource_org_unit.findUnique.mockResolvedValueOnce({
        org_unit_code: 'DND',
      });
      prismaMock.recreation_spatial_submission = {
        create: vi.fn().mockResolvedValue({
          application_guid: 'app-guid-auto-fail',
          submission_id: '1234567',
          tenure_id: 'REC123',
          org_unit_code: 'DND',
          status_request_type_code: 'RPO',
          purpose_code: 'N',
        }),
        findFirst: vi.fn(),
        update: vi.fn(),
      };
      vi.spyOn(service as any, 'resolveOrgUnitClientInfo').mockResolvedValue({
        client_number: '00133887',
        client_name: 'District Manager',
      });
      vi.spyOn(service as any, 'buildFeatureRequestElements').mockResolvedValue(
        [],
      );
      exhibitAServiceMock.autoGenerateForApplicationGuid.mockRejectedValueOnce(
        new Error('auto generation failed'),
      );
      const warnSpy = vi
        .spyOn((service as any).logger, 'warn')
        .mockImplementation(() => undefined);

      await service.createMapFeaturesFromValidatedFile('REC123', {
        features: [
          {
            section_id: 'S1',
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [0, 0],
                  [0, 1],
                  [1, 1],
                  [0, 0],
                ],
              ],
            },
          },
        ],
      } as any);

      await Promise.resolve();

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining(
          'Automatic Exhibit A generation failed for application_guid=app-guid-auto-fail',
        ),
      );
    });
  });

  describe('updateMapFeaturesFromValidatedFile (missing feature handling)', () => {
    it('treats amended features as new inserts when no active map features exist', async () => {
      prismaMock.$queryRaw
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ max_rmf_skey: 41 }])
        .mockResolvedValueOnce([{ next: 0 }])
        .mockResolvedValueOnce([]);

      const insertSpy = vi.spyOn(service as any, 'insertMapFeatureAndGeometry');

      await expect(
        service.updateGeospatialData('REC123', {
          newFeatures: [],
          amendedFeatures: [
            {
              section_id: 'Trail-Amended',
              geometry: {
                type: 'LineString',
                coordinates: [
                  [0, 0],
                  [1, 1],
                ],
              },
            },
          ],
          retiredFeatures: [],
          submitted_by: 'idir\\tester',
        } as any),
      ).resolves.toBeUndefined();

      expect(insertSpy).toHaveBeenCalledTimes(1);
      expect(insertSpy.mock.calls[0]?.[0]).toBe(42);
      expect(insertSpy.mock.calls[0]?.[1]).toBe('REC123');
    });

    it('throws when amending or retiring a non-existent feature', async () => {
      prismaMock.$queryRaw
        .mockResolvedValueOnce([{ rmf_skey: 1 }])
        .mockResolvedValueOnce([{ max_rmf_skey: 41 }])
        .mockResolvedValueOnce([{ next: 2 }])
        .mockResolvedValueOnce([]);

      const payload: any = {
        amendedFeatures: [
          {
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [0, 0],
                  [0, 1],
                  [1, 1],
                  [0, 0],
                ],
              ],
            },
            section_id: 'MissingAmended',
          },
        ],
        retiredFeatures: [
          {
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [0, 0],
                  [0, 1],
                  [1, 1],
                  [0, 0],
                ],
              ],
            },
            section_id: 'MissingRetired',
          },
        ],
      };

      await expect(
        service.updateGeospatialData('REC123', payload),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws when retiring a non-existent feature without amended entries', async () => {
      prismaMock.$queryRaw
        .mockResolvedValueOnce([{ rmf_skey: 1 }])
        .mockResolvedValueOnce([{ max_rmf_skey: 41 }])
        .mockResolvedValueOnce([{ next: 2 }])
        .mockResolvedValueOnce([]);

      await expect(
        service.updateGeospatialData('REC123', {
          retiredFeatures: [
            {
              geometry: {
                type: 'LineString',
                coordinates: [
                  [0, 0],
                  [1, 1],
                ],
              },
              section_id: 'MissingRetiredOnly',
            },
          ],
        } as any),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('upsertSitePointFromUtm', () => {
    it('executes upsert site point raw query successfully', async () => {
      prismaMock.$executeRaw.mockResolvedValueOnce(1);
      await expect(
        service.upsertSitePointFromUtm('REC123', 10, 500000, 5450000),
      ).resolves.toBeUndefined();
    });
  });

  describe('validateUtmAgainstFeatureGeometry (private via method execution / mocking)', () => {
    it('skips validation when feature count is 0 or row is missing', async () => {
      prismaMock.$queryRaw.mockResolvedValueOnce([
        { feature_count: BigInt(0), passes_check: null },
      ]);
      // Trigger via private method access using any cast
      await expect(
        (service as any).validateUtmAgainstFeatureGeometry(
          'REC123',
          10,
          500000,
          5450000,
        ),
      ).resolves.toBeUndefined();

      prismaMock.$queryRaw.mockResolvedValueOnce([]);
      await expect(
        (service as any).validateUtmAgainstFeatureGeometry(
          'REC123',
          10,
          500000,
          5450000,
        ),
      ).resolves.toBeUndefined();
    });

    it('throws BadRequestException when UTM check fails passes_check', async () => {
      prismaMock.$queryRaw.mockResolvedValueOnce([
        { feature_count: BigInt(1), passes_check: false },
      ]);
      await expect(
        (service as any).validateUtmAgainstFeatureGeometry(
          'REC123',
          10,
          500000,
          5450000,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('passes successfully when UTM check passes', async () => {
      prismaMock.$queryRaw.mockResolvedValueOnce([
        { feature_count: BigInt(1), passes_check: true },
      ]);
      await expect(
        (service as any).validateUtmAgainstFeatureGeometry(
          'REC123',
          10,
          500000,
          5450000,
        ),
      ).resolves.toBeUndefined();
    });
  });
});

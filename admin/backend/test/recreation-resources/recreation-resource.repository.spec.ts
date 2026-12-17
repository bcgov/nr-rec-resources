import { PrismaService } from '@/prisma.service';
import { ADMIN_SEARCH_PAGE_SIZE_VALUES } from '@/recreation-resources/dtos/admin-search-query.dto';
import { RecreationResourceRepository } from '@/recreation-resources/recreation-resource.repository';
import { syncManyToManyComposite } from '@/recreation-resources/utils/syncManyToManyUtils';
import { Prisma } from '@generated/prisma';
import { beforeEach, describe, expect, it, Mocked, vi } from 'vitest';

// Mock the utility function
vi.mock('@/recreation-resources/utils/syncManyToManyUtils', () => ({
  syncManyToManyComposite: vi.fn(),
}));

const createBaseTx = () => ({
  recreation_status: {
    findUnique: vi.fn().mockResolvedValue(null),
    create: vi.fn().mockResolvedValue({}),
    update: vi.fn().mockResolvedValue({}),
  },
  recreation_resource: {
    update: vi.fn().mockResolvedValue({}),
    findUnique: vi.fn().mockResolvedValue({ id: 'test' }),
  },
  recreation_access: {
    findMany: vi.fn(),
    deleteMany: vi.fn(),
    createMany: vi.fn(),
  },
  recreation_site_description: {
    findUnique: vi.fn(),
    deleteMany: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
  },
  recreation_driving_direction: {
    findUnique: vi.fn(),
    deleteMany: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
  },
});

type MockedPrismaService = Mocked<PrismaService> & {
  recreation_resource: {
    count: ReturnType<typeof vi.fn>;
    findMany: ReturnType<typeof vi.fn>;
    findUnique: ReturnType<typeof vi.fn>;
  };
};

describe('RecreationResourceRepository', () => {
  let repo: RecreationResourceRepository;
  let prisma: MockedPrismaService;

  beforeEach(() => {
    prisma = {
      $queryRawTyped: vi.fn(),
      $queryRaw: vi.fn(),
      recreation_resource: {
        findUnique: vi.fn(),
        count: vi.fn(),
        findMany: vi.fn(),
      },
      $transaction: vi.fn(),
    } as unknown as MockedPrismaService;
    repo = new RecreationResourceRepository(prisma);
    vi.clearAllMocks();
    prisma.$queryRaw.mockResolvedValue([{ exists: true }]);
  });

  describe('findSuggestions', () => {
    it('should return total and data from findSuggestions', async () => {
      const mockData = [
        {
          name: 'Test Resource',
          rec_resource_id: 'REC123',
          recreation_resource_type: 'RR',
          recreation_resource_type_code: 'RR',
        },
      ];
      prisma.$queryRawTyped.mockResolvedValue(mockData);

      const result = await repo.findSuggestions('Test');
      expect(result.total).toBe(1);
      expect(result.data?.[0]?.name).toBe('Test Resource');
      expect(result.data?.[0]?.rec_resource_id).toBe('REC123');
    });
  });

  describe('findOneById', () => {
    it('should call findUnique with correct args and return resource', async () => {
      const mockResource = { id: 'abc' };
      prisma.recreation_resource.findUnique.mockResolvedValue(mockResource);
      const result = await repo.findOneById('abc');
      expect(prisma.recreation_resource.findUnique).toHaveBeenCalledWith({
        where: { rec_resource_id: 'abc' },
        select: expect.anything(),
      });
      expect(result).toBe(mockResource);
    });

    it('should return null if not found', async () => {
      prisma.recreation_resource.findUnique.mockResolvedValue(null);
      const result = await repo.findOneById('notfound');
      expect(result).toBeNull();
    });

    it('should retry without user-days relation when recreation_user_days_code column is missing and cache fallback mode', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ exists: true }]);
      prisma.recreation_resource.findUnique
        .mockRejectedValueOnce(
          new Error(
            'Column "recreation_user_days_code" does not exist in the current database',
          ),
        )
        .mockResolvedValueOnce({ rec_resource_id: 'abc' })
        .mockResolvedValueOnce({ rec_resource_id: 'def' });

      const warnSpy = vi.spyOn((repo as any).logger, 'warn');

      const first = await repo.findOneById('abc');
      const second = await repo.findOneById('def');

      expect(first).toEqual({ rec_resource_id: 'abc' });
      expect(second).toEqual({ rec_resource_id: 'def' });
      expect(warnSpy).toHaveBeenCalledTimes(1);

      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
      expect(prisma.recreation_resource.findUnique).toHaveBeenCalledTimes(3);

      const firstSelect = prisma.recreation_resource.findUnique.mock
        .calls[0]?.[0]?.select as Record<string, unknown>;
      const fallbackSelect = prisma.recreation_resource.findUnique.mock
        .calls[1]?.[0]?.select as Record<string, unknown>;
      const cachedFallbackSelect = prisma.recreation_resource.findUnique.mock
        .calls[2]?.[0]?.select as Record<string, unknown>;

      expect(firstSelect).toHaveProperty('recreation_user_days_code_rel');
      expect(fallbackSelect).not.toHaveProperty(
        'recreation_user_days_code_rel',
      );
      expect(cachedFallbackSelect).not.toHaveProperty(
        'recreation_user_days_code_rel',
      );
    });

    it('should rethrow non-missing-column errors from findUnique', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ exists: true }]);
      prisma.recreation_resource.findUnique.mockRejectedValueOnce(
        new Error('connection reset by peer'),
      );

      await expect(repo.findOneById('abc')).rejects.toThrow(
        'connection reset by peer',
      );
    });
  });

  describe('findSummaryById', () => {
    it('should query summary select by rec_resource_id', async () => {
      const mockSummary = { rec_resource_id: 'REC123', name: 'Summary Name' };
      prisma.recreation_resource.findUnique.mockResolvedValue(
        mockSummary as any,
      );

      const result = await repo.findSummaryById('REC123');

      expect(prisma.recreation_resource.findUnique).toHaveBeenCalledWith({
        where: { rec_resource_id: 'REC123' },
        select: expect.anything(),
      });
      expect(result).toEqual(mockSummary);
    });
  });

  describe('isMissingColumnError', () => {
    it.each([
      'column `recreation_user_days_code`',
      'column "recreation_user_days_code"',
      'Column `recreation_user_days_code`',
      'Column "recreation_user_days_code"',
      'This column does not exist in the current database: recreation_resource.recreation_user_days_code',
    ])('should match expected missing-column format: %s', (message) => {
      expect(
        (repo as any).isMissingColumnError(
          message,
          'recreation_user_days_code',
        ),
      ).toBe(true);
    });

    it('should return false for unrelated errors', () => {
      expect(
        (repo as any).isMissingColumnError(
          'timeout while executing query',
          'recreation_user_days_code',
        ),
      ).toBe(false);
    });
  });

  describe('getNextRecResourceId', () => {
    it('should return max rec id plus one with zero padding', async () => {
      prisma.$queryRaw.mockResolvedValue([{ max_id: 123 }]);

      const result = await repo.getNextRecResourceId();

      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
      expect(result).toBe('REC000124');
    });

    it('should start at REC000001 when no records are found', async () => {
      prisma.$queryRaw.mockResolvedValue([{ max_id: null }]);

      const result = await repo.getNextRecResourceId();

      expect(result).toBe('REC000001');
    });
  });

  describe('searchResources', () => {
    it('should query count and page data with normalized filters', async () => {
      const mockData = [{ rec_resource_id: 'REC001' }];
      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue([42, mockData]);

      const result = await repo.searchResources({
        q: 'lake',
        page: 2,
        page_size: 50,
        sort: 'name:desc',
        type: ['SIT'],
        access: ['R'],
        closestCommunity: ['COMM1'],
      });

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.recreation_resource.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 50,
          take: 50,
        }),
      );
      expect(result).toEqual({
        total: 42,
        data: mockData,
      });
    });

    it('should build prisma where clauses for status, activities, campsites, community, and dates', async () => {
      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue([7, []]);

      await repo.searchResources({
        district: ['RDKA'],
        activities: ['5', 'bad'],
        status: ['1', 'oops'],
        establishment_date_from: '2024-01-01',
      });

      expect(prisma.recreation_resource.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            AND: expect.arrayContaining([
              { district_code: { in: ['RDKA'] } },
              {
                recreation_activity: {
                  some: {
                    recreation_activity_code: {
                      in: [5],
                    },
                  },
                },
              },
              {
                recreation_status: {
                  status_code: {
                    in: [1],
                  },
                },
              },
              {
                project_established_date: {
                  gte: new Date('2024-01-01'),
                  lte: undefined,
                },
              },
            ]),
          }),
        }),
      );
      expect(prisma.recreation_resource.findMany).toHaveBeenCalledWith({
        where: expect.anything(),
        select: expect.anything(),
        orderBy: { name: 'asc' },
        skip: 0,
        take: ADMIN_SEARCH_PAGE_SIZE_VALUES[0],
      });
    });

    it('should use raw SQL path for derived sorts and preserve returned order', async () => {
      prisma.$queryRaw
        .mockResolvedValueOnce([{ total: 2n }])
        .mockResolvedValueOnce([
          { rec_resource_id: 'REC002' },
          { rec_resource_id: 'REC001' },
        ]);
      prisma.recreation_resource.findMany.mockResolvedValue([
        { rec_resource_id: 'REC001' },
        { rec_resource_id: 'REC002' },
      ]);

      const result = await repo.searchResources({
        sort: 'fee:desc',
        page: 2,
        page_size: 25,
      });

      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
      expect(prisma.recreation_resource.findMany).toHaveBeenCalledWith({
        where: {
          rec_resource_id: {
            in: ['REC002', 'REC001'],
          },
        },
        select: expect.anything(),
      });
      expect(result).toEqual({
        total: 2,
        data: [{ rec_resource_id: 'REC002' }, { rec_resource_id: 'REC001' }],
      });

      const countQuery = prisma.$queryRaw.mock.calls[0]?.[0] as Prisma.Sql;
      const idsQuery = prisma.$queryRaw.mock.calls[1]?.[0] as Prisma.Sql;

      expect(countQuery.sql.replace(/\s+/g, ' ').trim()).toContain(
        'SELECT COUNT(*)::bigint AS total',
      );
      expect(idsQuery.sql.replace(/\s+/g, ' ').trim()).toContain(
        "ORDER BY COALESCE(fee_agg.fee_values, '') DESC, rr.rec_resource_id ASC",
      );
    });

    it('should use the derived-sort path when a public_access_status filter is set even for a non-derived sort', async () => {
      prisma.$queryRaw
        .mockResolvedValueOnce([{ total: 1n }])
        .mockResolvedValueOnce([{ rec_resource_id: 'REC001' }]);
      prisma.recreation_resource.findMany.mockResolvedValue([
        { rec_resource_id: 'REC001' },
      ]);

      const result = await repo.searchResources({
        sort: 'name:asc',
        public_access_status: ['Closed'],
      });

      // name:asc is not a RAW_SQL_SORT, so only the filter forces the raw path.
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);

      const countQuery = prisma.$queryRaw.mock.calls[0]?.[0] as Prisma.Sql;
      expect(countQuery.sql.replace(/\s+/g, ' ').trim()).toContain(
        'act_advisories_flat',
      );
      expect(countQuery.values).toContain('Closed');

      expect(result).toEqual({
        total: 1,
        data: [{ rec_resource_id: 'REC001' }],
      });
    });

    it('should return an empty data array when the derived-sort ID query returns no rows', async () => {
      prisma.$queryRaw
        .mockResolvedValueOnce([{ total: 0n }])
        .mockResolvedValueOnce([]);

      const result = await repo.searchResources({
        sort: 'activities:asc',
      });

      expect(prisma.recreation_resource.findMany).not.toHaveBeenCalled();
      expect(result).toEqual({
        total: 0,
        data: [],
      });
    });

    it('should filter resources with established=yes (project_established_date is not null)', async () => {
      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue([10, []]);

      await repo.searchResources({
        established: 'yes',
      });

      expect(prisma.recreation_resource.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            AND: expect.arrayContaining([
              {
                project_established_date: {
                  not: {
                    equals: null,
                  },
                },
              },
            ]),
          }),
        }),
      );
    });

    it('should filter resources with established=no (project_established_date is null)', async () => {
      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue([5, []]);

      await repo.searchResources({
        established: 'no',
      });

      expect(prisma.recreation_resource.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            AND: expect.arrayContaining([
              {
                project_established_date: {
                  equals: null,
                },
              },
            ]),
          }),
        }),
      );
    });

    it('should not apply default archived exclusion when includeArchived is true', async () => {
      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue([2, []]);

      await repo.searchResources(
        {
          q: 'lake',
        },
        { includeArchived: true },
      );

      const where = prisma.recreation_resource.count.mock.calls[0]?.[0]
        ?.where as { AND?: Array<Record<string, unknown>> };
      const hasDefaultArchivedExclusion =
        where.AND?.some(
          (condition) =>
            Array.isArray((condition as { OR?: unknown[] }).OR) &&
            JSON.stringify(condition).includes('rec_status_code'),
        ) ?? false;

      expect(hasDefaultArchivedExclusion).toBe(false);
    });

    it('should replace single/multiple spaces with PostgreSQL ILIKE wildcard (%) in search clause', async () => {
      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue([5, []]);

      // Act
      await repo.searchResources({
        q: 'Nice   Lake', // Input with multiple spaces
        page: 2,
        page_size: 25,
      });

      expect(prisma.recreation_resource.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            AND: expect.arrayContaining([
              {
                OR: [
                  {
                    name: {
                      contains: 'Nice%Lake', // <-- Verifies 'Nice   Lake' was converted to 'Nice%Lake'
                      mode: 'insensitive',
                    },
                  },
                  {
                    rec_resource_id: {
                      contains: 'Nice   Lake',
                      mode: 'insensitive',
                    },
                  },
                  {
                    closest_community: {
                      contains: 'Nice   Lake',
                      mode: 'insensitive',
                    },
                  },
                ],
              },
              {
                OR: [
                  { rec_status_code: null },
                  { rec_status_code: { not: 'AR' } },
                ],
              },
            ]),
          },
        }),
      );
    });

    it('should ignore established filter when value is invalid', async () => {
      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue([15, []]);

      await repo.searchResources({
        established: 'invalid',
      });

      const countCall = prisma.recreation_resource.count.mock.calls[0];
      const whereClause = countCall?.[0]?.where;

      // Verify that the invalid established value doesn't add a project_established_date filter
      if (whereClause?.AND) {
        const hasEstablishedFilter = whereClause.AND.some(
          (condition: any) => condition?.project_established_date,
        );
        expect(hasEstablishedFilter).toBe(false);
      }
    });

    it('should ignore established filter when it is undefined', async () => {
      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue([15, []]);

      await repo.searchResources({
        established: undefined,
      });

      const countCall = prisma.recreation_resource.count.mock.calls[0];
      const whereClause = countCall?.[0]?.where;

      // Verify that undefined established value doesn't add a project_established_date filter
      if (whereClause?.AND) {
        const hasEstablishedFilter = whereClause.AND.some(
          (condition: any) => condition?.project_established_date,
        );
        expect(hasEstablishedFilter).toBe(false);
      }
    });

    it('should combine established filter with other filters', async () => {
      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue([3, []]);

      await repo.searchResources({
        established: 'yes',
        district: ['ABC'],
        status: ['1'],
      });

      expect(prisma.recreation_resource.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            AND: expect.arrayContaining([
              {
                project_established_date: {
                  not: {
                    equals: null,
                  },
                },
              },
              { district_code: { in: ['ABC'] } },
              {
                recreation_status: {
                  status_code: {
                    in: [1],
                  },
                },
              },
            ]),
          }),
        }),
      );
    });

    it('should apply display_on_public_site filter when exactly one visibility value is provided', async () => {
      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue([1, []]);

      await repo.searchResources({
        display_on_public_site: ['true'],
      });

      expect(prisma.recreation_resource.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            AND: expect.arrayContaining([
              {
                display_on_public_site: true,
              },
            ]),
          }),
        }),
      );
    });

    it('should skip display_on_public_site filter when both true and false are provided', async () => {
      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue([1, []]);

      await repo.searchResources({
        display_on_public_site: ['true', 'false'],
      });

      const where = prisma.recreation_resource.count.mock.calls[0]?.[0]
        ?.where as { AND?: Array<Record<string, unknown>> };

      const hasVisibilityFilter =
        where.AND?.some((condition) => 'display_on_public_site' in condition) ??
        false;
      expect(hasVisibilityFilter).toBe(false);
    });

    it('should use explicit rec_status filters instead of the default archived exclusion', async () => {
      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue([1, []]);

      await repo.searchResources({
        rec_status: ['HI', 'AR'],
      });

      const where = prisma.recreation_resource.count.mock.calls[0]?.[0]
        ?.where as { AND?: Array<Record<string, unknown>> };

      expect(where.AND).toEqual(
        expect.arrayContaining([{ rec_status_code: { in: ['HI', 'AR'] } }]),
      );

      const hasDefaultArchivedExclusion =
        where.AND?.some(
          (condition) =>
            Array.isArray((condition as { OR?: unknown[] }).OR) &&
            JSON.stringify(condition).includes('{"not":"AR"}'),
        ) ?? false;
      expect(hasDefaultArchivedExclusion).toBe(false);
    });
  });

  describe('update', () => {
    it('should update resource and return updated payload', async () => {
      const recId = 'res1';
      const updateData = {
        status_code: 1,
        maintenance_standard_code: '2',
      } as any;

      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockImplementation(async (cb: any) => {
        const tx = createBaseTx();
        tx.recreation_resource.findUnique.mockResolvedValue({ id: recId });
        return cb(tx);
      });

      const result = await repo.update(recId, updateData);
      expect(result).toEqual({ id: recId });
      expect(prisma.$transaction).toHaveBeenCalled();
    });

    it('should normalize empty control_access_code to null when updating main resource fields', async () => {
      const recId = 'res-control-access';
      const updateData = {
        control_access_code: '',
      } as any;

      let capturedTx: ReturnType<typeof createBaseTx>;
      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockImplementation(async (cb: any) => {
        capturedTx = createBaseTx();
        capturedTx.recreation_resource.findUnique.mockResolvedValue({
          id: recId,
        });
        return cb(capturedTx);
      });

      await repo.update(recId, updateData);

      expect(capturedTx!.recreation_resource.update).toHaveBeenCalledWith({
        where: { rec_resource_id: recId },
        data: { control_access_code: null },
        select: { rec_resource_id: true },
      });
    });

    it('should call syncManyToManyComposite with correct parameters for access_codes', async () => {
      const recId = 'res2';
      const updateData = {
        access_codes: [
          { access_code: 'AC1', sub_access_codes: ['S1', 'S2'] },
          { access_code: 'AC2', sub_access_codes: ['S3'] },
        ],
      } as any;

      let capturedTx: ReturnType<typeof createBaseTx>;
      let capturedConfig: any;
      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockImplementation(async (cb: any) => {
        capturedTx = createBaseTx();
        capturedTx.recreation_resource.findUnique.mockResolvedValue({
          id: recId,
        });
        return cb(capturedTx);
      });

      // Capture the config to test the functions
      vi.mocked(syncManyToManyComposite).mockImplementation(async (config) => {
        capturedConfig = config;
        return Promise.resolve();
      });

      await repo.update(recId, updateData);

      expect(syncManyToManyComposite).toHaveBeenCalledWith({
        tx: capturedTx!,
        tableName: 'recreation_access',
        where: { rec_resource_id: recId },
        newKeys: expect.arrayContaining([
          { access_code: 'AC1', sub_access_code: 'S1' },
          { access_code: 'AC1', sub_access_code: 'S2' },
          { access_code: 'AC2', sub_access_code: 'S3' },
        ]),
        createData: expect.any(Function),
      });

      // Verify the functions work correctly (improves coverage)
      expect(capturedConfig).toBeDefined();
      expect(
        capturedConfig.createData({
          access_code: 'AC1',
          sub_access_code: 'S1',
        }),
      ).toEqual({
        rec_resource_id: recId,
        access_code: 'AC1',
        sub_access_code: 'S1',
      });
    });

    it('should handle access_codes with no sub_access_codes', async () => {
      const recId = 'res3';
      const updateData = {
        access_codes: [{ access_code: 'AC1', sub_access_codes: [] }],
      } as any;

      let capturedTx: ReturnType<typeof createBaseTx>;
      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockImplementation(async (cb: any) => {
        capturedTx = createBaseTx();
        capturedTx.recreation_resource.findUnique.mockResolvedValue({
          id: recId,
        });
        return cb(capturedTx);
      });

      await repo.update(recId, updateData);

      expect(syncManyToManyComposite).toHaveBeenCalledWith(
        expect.objectContaining({
          newKeys: expect.arrayContaining([
            { access_code: 'AC1', sub_access_code: null },
          ]),
        }),
      );
    });

    it('should handle empty access_codes array', async () => {
      const recId = 'res4';
      const updateData = { access_codes: [] } as any;

      let capturedTx: ReturnType<typeof createBaseTx>;
      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockImplementation(async (cb: any) => {
        capturedTx = createBaseTx();
        capturedTx.recreation_resource.findUnique.mockResolvedValue({
          id: recId,
        });
        return cb(capturedTx);
      });

      await repo.update(recId, updateData);

      expect(syncManyToManyComposite).toHaveBeenCalledWith(
        expect.objectContaining({
          newKeys: [],
        }),
      );
    });

    it('should throw when updatedResource is not found after update', async () => {
      const recId = 'res5';
      const updateData = { maintenance_standard_code: '5' } as any;

      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockImplementation(async (cb: any) => {
        const tx = createBaseTx();
        tx.recreation_resource.findUnique.mockResolvedValue(null);
        return cb(tx);
      });

      const loggerSpy = vi.spyOn((repo as any).logger, 'error');

      await expect(repo.update(recId, updateData)).rejects.toThrow(
        'Resource not found after update',
      );

      expect(loggerSpy).toHaveBeenCalled();
    });

    it('should re-throw Prisma errors for service layer to handle', async () => {
      const recId = 'res6';
      const updateData = { status_code: 1 } as any;

      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockRejectedValue(new Error('Database connection failed'));

      await expect(repo.update(recId, updateData)).rejects.toThrow(
        'Database connection failed',
      );
    });

    it('should log errors before re-throwing', async () => {
      const recId = 'res7';
      const updateData = { status_code: 1 } as any;

      (
        prisma.$transaction as unknown as ReturnType<typeof vi.fn>
      ).mockRejectedValue(new Error('Some database error'));

      const loggerSpy = vi.spyOn((repo as any).logger, 'error');

      await expect(repo.update(recId, updateData)).rejects.toThrow();
      expect(loggerSpy).toHaveBeenCalled();
    });

    it.each([
      {
        data: { site_description: 'New desc' },
        existing: null,
        expectedMethod: 'create',
      },
      {
        data: { site_description: 'Updated' },
        existing: { rec_resource_id: 'rec1', description: 'Old' },
        expectedMethod: 'update',
      },
      {
        data: { site_description: null },
        existing: { rec_resource_id: 'rec1', description: 'Old' },
        expectedMethod: 'update',
      },
      {
        data: { site_description: null },
        existing: null,
        expectedMethod: 'create',
      },
      {
        data: { driving_directions: 'New directions' },
        existing: null,
        expectedMethod: 'create',
      },
      {
        data: { driving_directions: 'Updated directions' },
        existing: { rec_resource_id: 'rec1', description: 'Old' },
        expectedMethod: 'update',
      },
      {
        data: { driving_directions: null },
        existing: { rec_resource_id: 'rec1', description: 'Old' },
        expectedMethod: 'update',
      },
      {
        data: { driving_directions: null },
        existing: null,
        expectedMethod: 'create',
      },
    ])(
      'should handle description field updates: %j',
      async ({ data, existing, expectedMethod }) => {
        const recId = 'rec1234';
        let capturedTx: ReturnType<typeof createBaseTx>;

        (
          prisma.$transaction as unknown as ReturnType<typeof vi.fn>
        ).mockImplementation(async (cb: any) => {
          capturedTx = createBaseTx();
          capturedTx.recreation_resource.findUnique.mockResolvedValue({
            id: recId,
          });
          capturedTx.recreation_site_description.findUnique.mockResolvedValue(
            existing,
          );
          capturedTx.recreation_driving_direction.findUnique.mockResolvedValue(
            existing,
          );
          return cb(capturedTx);
        });

        await repo.update(recId, data as any);

        const tableName =
          data.site_description !== undefined
            ? 'recreation_site_description'
            : 'recreation_driving_direction';

        expect(capturedTx![tableName][expectedMethod]).toHaveBeenCalled();
      },
    );

    it.each([
      {
        existing: null,
        status_code: 10,
        expectedMethod: 'create',
      },
      {
        existing: { rec_resource_id: 'status-case', status_code: 9 },
        status_code: 11,
        expectedMethod: 'update',
      },
    ])(
      'should %s when existing status is %j',
      async ({ existing, status_code, expectedMethod }) => {
        const recId = 'status-case';
        let capturedTx: ReturnType<typeof createBaseTx>;

        (
          prisma.$transaction as unknown as ReturnType<typeof vi.fn>
        ).mockImplementationOnce(async (cb: any) => {
          capturedTx = createBaseTx();
          capturedTx.recreation_status.findUnique.mockResolvedValue(existing);
          capturedTx.recreation_resource.findUnique.mockResolvedValue({
            id: recId,
          });
          return cb(capturedTx);
        });

        await repo.update(recId, { status_code } as any);

        if (expectedMethod === 'create') {
          expect(capturedTx!.recreation_status.create).toHaveBeenCalledWith({
            data: {
              rec_resource_id: recId,
              status_code,
              comment: 'Closed status',
            },
          });
        } else {
          expect(capturedTx!.recreation_status.update).toHaveBeenCalledWith({
            where: { rec_resource_id: recId },
            data: { status_code },
          });
        }
      },
    );
  });

  describe('hasActiveSncscRequestForRecResourceId', () => {
    it.each([
      { rows: [{ exists: true }], expected: true },
      { rows: [{ exists: false }], expected: false },
      { rows: [], expected: false },
    ])('returns $expected for $rows', async ({ rows, expected }) => {
      prisma.$queryRaw.mockResolvedValueOnce(rows);

      await expect(
        repo.hasActiveSncscRequestForRecResourceId('REC000123'),
      ).resolves.toBe(expected);

      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
      const query = prisma.$queryRaw.mock.calls[0]?.[0] as Prisma.Sql;
      const normalizedSql = query.sql.replace(/\s+/g, ' ').trim();
      expect(normalizedSql).toContain('SELECT EXISTS');
      expect(normalizedSql).toContain(
        'FROM rst.recreation_spatial_submission rss',
      );
      expect(normalizedSql).toContain('rss.tenure_id = ?');
      expect(normalizedSql).toContain('rss.status IS NOT NULL');
      expect(normalizedSql).toContain(
        "rss.status NOT IN ('APP', 'REJ', 'FAI')",
      );
      expect(query.values).toEqual(['REC000123']);
    });

    it('propagates database errors instead of permitting an archive', async () => {
      const error = new Error('Database unavailable');
      prisma.$queryRaw.mockRejectedValueOnce(error);

      await expect(
        repo.hasActiveSncscRequestForRecResourceId('REC000123'),
      ).rejects.toBe(error);
    });
  });

  describe('findPendingMapFeatureRequests', () => {
    it('should return pending map feature request rows with numeric feature_count', async () => {
      prisma.$queryRaw.mockResolvedValue([
        {
          submission_id: 'SUB-1',
          application_guid: 'app-guid-1',
          status_request_guid: 'status-guid-1',
          rec_resource_id: 'REC000123',
          name: 'Test Lake',
          district_description: 'Test District',
          recreation_district: 'Test District',
          natural_resource_district: 'Natural Test District',
          recreation_type: 'Recreation Site',
          purpose_code: 'A',
          amend_status_code: 'PND',
          feature_count: 3n,
          requested_at: new Date('2026-09-23T21:27:08.826Z'),
          geometry_types: ['Polygon'],
          exhibit_a_url: 'https://example.com/exhibit-a.pdf',
        },
      ]);

      const result = await repo.findPendingMapFeatureRequests();

      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
      const query = prisma.$queryRaw.mock.calls[0]?.[0] as Prisma.Sql;
      const normalizedSql = query.sql.replace(/\s+/g, ' ').trim();
      expect(normalizedSql).toContain('rss.submission_id');
      expect(normalizedSql).toContain(
        'rss.application_guid::text AS application_guid',
      );
      expect(normalizedSql).toContain(
        'rss.status_request_guid::text AS status_request_guid',
      );
      expect(normalizedSql).toContain(
        'MAX(rss.adjudication_report_document_uri) AS exhibit_a_url',
      );

      expect(result).toEqual([
        {
          submission_id: 'SUB-1',
          application_guid: 'app-guid-1',
          status_request_guid: 'status-guid-1',
          rec_resource_id: 'REC000123',
          name: 'Test Lake',
          district_description: 'Test District',
          recreation_district: 'Test District',
          natural_resource_district: 'Natural Test District',
          recreation_type: 'Recreation Site',
          purpose_code: 'A',
          amend_status_code: 'PND',
          feature_count: 3,
          requested_at: new Date('2026-09-23T21:27:08.826Z'),
          geometry_types: ['Polygon'],
          exhibit_a_url: 'https://example.com/exhibit-a.pdf',
        },
      ]);
    });

    it('should return map feature requests filtered by recreation resource id', async () => {
      prisma.$queryRaw.mockResolvedValue([
        {
          rec_resource_id: 'REC000999',
          name: 'Filtered Lake',
          district_description: 'Filtered District',
          recreation_district: 'Filtered District',
          natural_resource_district: 'Filtered NRD',
          recreation_type: 'Trail',
          amend_status_code: 'PND',
          feature_count: 2n,
          requested_at: null,
          geometry_types: ['LineString'],
        },
      ]);

      const result =
        await repo.findMapFeatureRequestsByRecResourceId('REC000999');

      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
      const query = prisma.$queryRaw.mock.calls[0]?.[0] as Prisma.Sql;
      expect(query.values).toContain('REC000999');
      expect(query.sql).toContain("rss.status IS DISTINCT FROM 'FAI'");
      expect(result).toEqual([
        {
          rec_resource_id: 'REC000999',
          name: 'Filtered Lake',
          district_description: 'Filtered District',
          recreation_district: 'Filtered District',
          natural_resource_district: 'Filtered NRD',
          recreation_type: 'Trail',
          amend_status_code: 'PND',
          feature_count: 2,
          requested_at: null,
          geometry_types: ['LineString'],
        },
      ]);
    });
  });
});

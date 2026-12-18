import { UserContextService } from '@/common/modules/user-context/user-context.service';
import { PrismaService } from '@/prisma.service';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateSavedSearchFilterDto } from './dto/create-saved-search-filter.dto';
import { UpdateSavedSearchFilterDto } from './dto/update-saved-search-filter.dto';

const FILTER_ARRAY_FIELDS = [
  'type',
  'district',
  'activities',
  'access',
  'closestCommunity',
  'publicAccessStatus',
  'recStatus',
] as const;
const FILTER_STRING_FIELDS = [
  'visibleOnWebsite',
  'establishment_date_from',
  'establishment_date_to',
  'established',
] as const;
const SORT_VALUES = [
  'name:asc',
  'name:desc',
  'rec_resource_id:asc',
  'rec_resource_id:desc',
  'type:asc',
  'type:desc',
  'established_date:asc',
  'established_date:desc',
  'activities:asc',
  'activities:desc',
  'access:asc',
  'access:desc',
  'fee:asc',
  'fee:desc',
  'community:asc',
  'community:desc',
  'campsites:asc',
  'campsites:desc',
  'district:asc',
  'district:desc',
  'display_on_public_site:asc',
  'display_on_public_site:desc',
  'file_status:asc',
  'file_status:desc',
  'public_access_status:asc',
  'public_access_status:desc',
  'updated_at:asc',
  'updated_at:desc',
] as const;
const COLUMN_IDS = [
  'rec_resource_id',
  'name',
  'recreation_resource_type',
  'district',
  'public_access_status',
  'display_on_public_site',
  'fee_indicators',
  'project_established_date',
  'updated_at',
  'access_types',
  'file_status',
  'closest_community',
  'defined_campsites',
] as const;

@Injectable()
export class SavedSearchFiltersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly userContext: UserContextService,
  ) {}

  private getOwner(): string {
    const user = this.userContext.getCurrentUser();
    if (!user.idir_username) {
      throw new ForbiddenException(
        'Saved filters are available to IDIR users only',
      );
    }
    return user.idir_username.trim().toLowerCase();
  }

  private normalizeFilters(value: Record<string, unknown>) {
    const filters: Record<string, string | string[] | undefined> = {};
    for (const key of Object.keys(value)) {
      if (
        !(FILTER_ARRAY_FIELDS as readonly string[]).includes(key) &&
        !(FILTER_STRING_FIELDS as readonly string[]).includes(key)
      ) {
        throw new BadRequestException(
          `Unsupported saved search filter: ${key}`,
        );
      }
    }
    for (const key of FILTER_ARRAY_FIELDS) {
      const entries = value[key];
      if (entries === undefined) {
        filters[key] = [];
      } else if (
        Array.isArray(entries) &&
        entries.length <= 100 &&
        entries.every(
          (entry) => typeof entry === 'string' && entry.length <= 200,
        )
      ) {
        filters[key] = [
          ...new Set(entries.map((entry) => entry.trim()).filter(Boolean)),
        ];
      } else {
        throw new BadRequestException(
          `Invalid value for saved search filter: ${key}`,
        );
      }
    }
    for (const key of FILTER_STRING_FIELDS) {
      const entry = value[key];
      if (entry === undefined || entry === null || entry === '') {
        filters[key] = undefined;
      } else if (typeof entry !== 'string' || entry.length > 200) {
        throw new BadRequestException(
          `Invalid value for saved search filter: ${key}`,
        );
      } else {
        filters[key] = entry.trim();
      }
    }
    if (
      filters.established &&
      !['yes', 'no'].includes(filters.established as string)
    ) {
      throw new BadRequestException('Established filter must be yes or no');
    }
    if (
      filters.visibleOnWebsite &&
      !['visible', 'hidden'].includes(filters.visibleOnWebsite as string)
    ) {
      throw new BadRequestException(
        'Visible on website filter must be visible or hidden',
      );
    }
    for (const key of [
      'establishment_date_from',
      'establishment_date_to',
    ] as const) {
      const date = filters[key];
      if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date as string)) {
        throw new BadRequestException(
          `${key} must be a date in YYYY-MM-DD format`,
        );
      }
    }
    return filters;
  }

  private normalizeSort(sort: string): (typeof SORT_VALUES)[number] {
    if (!(SORT_VALUES as readonly string[]).includes(sort)) {
      throw new BadRequestException('Unsupported saved search sort order');
    }
    return sort as (typeof SORT_VALUES)[number];
  }

  private normalizeColumns(columns: string[]): string[] {
    if (
      !columns.every((column) =>
        (COLUMN_IDS as readonly string[]).includes(column),
      )
    ) {
      throw new BadRequestException(
        'One or more saved search columns are unsupported',
      );
    }
    const normalized = [...new Set(columns)];
    if (!normalized.includes('rec_resource_id')) {
      normalized.unshift('rec_resource_id');
    }
    return normalized;
  }

  private normalizeName(name: string): string {
    const normalized = name.trim();
    if (!normalized)
      throw new BadRequestException('Saved filter name is required');
    return normalized;
  }

  private async ensureOwned(id: string, owner: string) {
    const saved = await this.prisma.saved_search_filter.findFirst({
      where: { id, idir_username: owner },
    });
    if (!saved) throw new NotFoundException('Saved filter not found');
    return saved;
  }

  private async setDefault(owner: string, isDefault: boolean) {
    if (isDefault) {
      await this.prisma.saved_search_filter.updateMany({
        where: { idir_username: owner, is_default: true },
        data: { is_default: false },
      });
    }
  }

  async list() {
    return this.prisma.saved_search_filter.findMany({
      where: { idir_username: this.getOwner() },
      orderBy: [
        { is_default: 'desc' },
        { last_used_at: 'desc' },
        { updated_at: 'desc' },
      ],
    });
  }

  async create(dto: CreateSavedSearchFilterDto) {
    const owner = this.getOwner();
    const isDefault = dto.is_default ?? false;
    const normalized = {
      name: this.normalizeName(dto.name),
      filters: this.normalizeFilters(dto.filters),
      columns: this.normalizeColumns(dto.columns),
      sort: this.normalizeSort(dto.sort),
      is_default: isDefault,
    };
    if (isDefault) await this.setDefault(owner, true);
    try {
      return await this.prisma.saved_search_filter.create({
        data: { ...normalized, idir_username: owner },
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw new BadRequestException(
          'A saved filter with that name already exists',
        );
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateSavedSearchFilterDto) {
    const owner = this.getOwner();
    await this.ensureOwned(id, owner);
    if (dto.is_default === true) await this.setDefault(owner, true);
    const data = {
      ...(dto.name !== undefined && { name: this.normalizeName(dto.name) }),
      ...(dto.filters !== undefined && {
        filters: this.normalizeFilters(dto.filters),
      }),
      ...(dto.columns !== undefined && {
        columns: this.normalizeColumns(dto.columns),
      }),
      ...(dto.sort !== undefined && { sort: this.normalizeSort(dto.sort) }),
      ...(dto.is_default !== undefined && { is_default: dto.is_default }),
    };
    try {
      return await this.prisma.saved_search_filter.update({
        where: { id, idir_username: owner },
        data,
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw new BadRequestException(
          'A saved filter with that name already exists',
        );
      }
      throw error;
    }
  }

  async remove(id: string) {
    const owner = this.getOwner();
    await this.ensureOwned(id, owner);
    return this.prisma.saved_search_filter.delete({
      where: { id, idir_username: owner },
    });
  }

  async markUsed(id: string) {
    const owner = this.getOwner();
    await this.ensureOwned(id, owner);
    return this.prisma.saved_search_filter.update({
      where: { id, idir_username: owner },
      data: { last_used_at: new Date() },
    });
  }
}

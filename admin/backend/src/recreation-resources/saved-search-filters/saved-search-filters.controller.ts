import {
  AUTH_STRATEGY,
  AuthRoles,
  AuthRolesGuard,
  RecreationResourceAuthRole,
  ROLE_MODE,
} from '@/auth';
import { CreateSavedSearchFilterDto } from '@/recreation-resources/saved-search-filters/dto/create-saved-search-filter.dto';
import { UpdateSavedSearchFilterDto } from '@/recreation-resources/saved-search-filters/dto/update-saved-search-filter.dto';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SavedSearchFiltersService } from './saved-search-filters.service';

@ApiTags('saved-search-filters')
@ApiBearerAuth(AUTH_STRATEGY.KEYCLOAK)
@UseGuards(AuthGuard(AUTH_STRATEGY.KEYCLOAK), AuthRolesGuard)
@AuthRoles(
  [
    RecreationResourceAuthRole.RST_IDIR_VIEWER,
    RecreationResourceAuthRole.RST_VIEWER,
    RecreationResourceAuthRole.RST_ADMIN,
    RecreationResourceAuthRole.RST_SUPER_ADMIN,
  ],
  ROLE_MODE.ANY,
)
@Controller({ path: 'saved-search-filters', version: '1' })
export class SavedSearchFiltersController {
  constructor(private readonly service: SavedSearchFiltersService) {}

  @Get()
  @ApiOperation({
    operationId: 'getSavedSearchFilters',
    summary: 'List the current IDIR user’s saved search filters',
  })
  @ApiResponse({
    status: 200,
    description: 'Saved filters belonging to the current IDIR user',
  })
  list() {
    return this.service.list();
  }

  @Post()
  @ApiOperation({
    operationId: 'createSavedSearchFilter',
    summary: 'Save a search filter configuration',
  })
  @ApiResponse({ status: 201, description: 'Saved search filter created' })
  create(@Body() dto: CreateSavedSearchFilterDto) {
    return this.service.create(dto);
  }

  @Put(':id')
  @ApiOperation({
    operationId: 'updateSavedSearchFilter',
    summary: 'Update a saved search filter',
  })
  @ApiResponse({ status: 200, description: 'Saved search filter updated' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSavedSearchFilterDto,
  ) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({
    operationId: 'deleteSavedSearchFilter',
    summary: 'Delete a saved search filter',
  })
  @ApiResponse({ status: 200, description: 'Saved search filter deleted' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.remove(id);
  }

  @Post(':id/use')
  @ApiOperation({
    operationId: 'useSavedSearchFilter',
    summary: 'Record use of and load a saved search filter',
  })
  @ApiResponse({
    status: 200,
    description: 'Saved search filter with updated recent-use time',
  })
  use(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.markUsed(id);
  }
}

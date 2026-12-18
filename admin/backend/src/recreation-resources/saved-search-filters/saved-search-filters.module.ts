import { PrismaModule } from '@/prisma.module';
import { PrismaService } from '@/prisma.service';
import { Module } from '@nestjs/common';
import { SavedSearchFiltersController } from './saved-search-filters.controller';
import { SavedSearchFiltersService } from './saved-search-filters.service';

@Module({
  imports: [PrismaModule],
  controllers: [SavedSearchFiltersController],
  providers: [SavedSearchFiltersService, PrismaService],
  exports: [SavedSearchFiltersService],
})
export class SavedSearchFiltersModule {}

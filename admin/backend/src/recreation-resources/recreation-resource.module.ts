import { Module } from '@nestjs/common';
import { RecreationResourceController } from './recreation-resource.controller';
import { RecreationResourceService } from './recreation-resource.service';
import { RecreationResourceRepository } from './recreation-resource.repository';
import { PrismaService } from '@/prisma.service';
import { ConfigModule } from '@nestjs/config';
import { ResourceDocsModule } from '@/resource-docs/resource-docs.module';
import { ResourceImagesModule } from '@/resource-images/resource-images.module';
import { EstablishmentOrderDocsModule } from '@/establishment-order-docs/establishment-order-docs.module';
import { ExhibitADocsModule } from '@/exhibit-a-docs/exhibit-a-docs.module';
import { OptionsModule } from './options/options.module';
import { UserContextModule } from '../common/modules/user-context/user-context.module';
import { ActivitiesModule } from './activities/activities.module';
import { FeaturesModule } from './features/features.module';
import { FeesModule } from './fees/fees.module';
import { NotesModule } from './notes/notes.module';
import { GeospatialModule } from './geospatial/geospatial.module';
import { ExportsModule } from './exports/exports.module';
import { ReservationModule } from './reservation/reservation.module';
import { TrailsModule } from './trails/trails.module';
import { AdvisoriesModule } from './advisories/advisories.module';
import { RecreationAssetModule } from '@/resource-asset/resource-asset.module';
import { SncscModule } from '@/sncsc/sncsc.module';
import { SavedSearchFiltersModule } from './saved-search-filters/saved-search-filters.module';

@Module({
  imports: [
    ConfigModule,
    ResourceDocsModule,
    ResourceImagesModule,
    EstablishmentOrderDocsModule,
    ExhibitADocsModule,
    FeesModule,
    NotesModule,
    GeospatialModule,
    OptionsModule,
    UserContextModule,
    ActivitiesModule,
    FeaturesModule,
    ExportsModule,
    ReservationModule,
    TrailsModule,
    AdvisoriesModule,
    RecreationAssetModule,
    SncscModule,
    SavedSearchFiltersModule,
  ],
  controllers: [RecreationResourceController],
  providers: [
    RecreationResourceService,
    RecreationResourceRepository,
    PrismaService,
  ],
  exports: [RecreationResourceService],
})
export class RecreationResourceModule {}

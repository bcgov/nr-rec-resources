import { DynamicModule, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { ClsModule } from 'nestjs-cls';
import { registerExternalCallMetrics } from '../external-call/external-call.tracker';
import { ApiMetricsInterceptor } from './api-metrics.interceptor';
import { ApiMetricsService } from './api-metrics.service';
import { OperationNameUtil } from './operation-name.util';

export interface ApiMetricsModuleOptions {
  namespacePrefix: string;
}

@Module({})
export class ApiMetricsModule {
  static forRoot(options: ApiMetricsModuleOptions): DynamicModule {
    return {
      module: ApiMetricsModule,
      imports: [ConfigModule, ClsModule.forFeature()],
      providers: [
        Reflector,
        OperationNameUtil,
        {
          provide: ApiMetricsService,
          useFactory: (configService: ConfigService) => {
            const service = new ApiMetricsService(
              configService,
              options.namespacePrefix,
            );
            // outbound call tracking is a plain function, so hand it the
            // service here instead of injecting it into every caller
            registerExternalCallMetrics(service);
            return service;
          },
          inject: [ConfigService],
        },
        {
          provide: 'APP_INTERCEPTOR',
          useClass: ApiMetricsInterceptor,
        },
      ],
      exports: [ApiMetricsService, OperationNameUtil],
    };
  }
}

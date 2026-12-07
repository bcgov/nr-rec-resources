import { AllExceptionsFilter } from '@/common/filters/all-exceptions.filter';
import { globalValidationPipe } from '@/config/global-validation-pipe.config';
import { VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ApiMetricsService } from '@shared/api/api-metrics/api-metrics.service';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import {
  ACT_ADVISORIES_PATH,
  ACT_ADVISORIES_ROUTE_PREFIX,
} from './act/act.constants';
import { AppConfigService } from './app-config/app-config.service';
import { BCGW_PATH, BCGW_ROUTE_PREFIX } from './bcgw/bcgw.constants';
import {
  EXHIBIT_A_PATH,
  EXHIBIT_A_ROUTE_PREFIX,
} from './exhibit-a/exhibit-a.constants';
import {
  SNCSC_SPATIAL_SUBMISSIONS_PATH,
  SNCSC_SPATIAL_SUBMISSIONS_ROUTE_PREFIX,
} from './sncsc/sncsc.constants';
import { AppModule } from './app.module';
import { createRouteFailureMetricsHandler } from './config/route-failure-metrics.config';
import { createSwaggerActTokenProxyHandler } from './config/swagger-act-token-proxy.config';
import { setupAdminSwagger } from './config/swagger.config';
import { customLogger } from './common/logger.config';

const SWAGGER_ACT_TOKEN_PROXY_PATH = '/api/docs/oauth2/token';

// Routes external systems call into. Each one gets failure metrics + logs,
// and needs a matching entry in integration_routes in monitoring.tf.
const INTEGRATION_ROUTES = [
  { prefix: ACT_ADVISORIES_ROUTE_PREFIX, route: ACT_ADVISORIES_PATH },
  {
    prefix: SNCSC_SPATIAL_SUBMISSIONS_ROUTE_PREFIX,
    route: SNCSC_SPATIAL_SUBMISSIONS_PATH,
  },
  { prefix: EXHIBIT_A_ROUTE_PREFIX, route: EXHIBIT_A_PATH },
  { prefix: BCGW_ROUTE_PREFIX, route: BCGW_PATH },
];

/**
 * Bootstrap function to initialize the NestJS application.
 */
export async function bootstrap() {
  const app: NestExpressApplication =
    await NestFactory.create<NestExpressApplication>(AppModule, {
      logger: customLogger,
    });

  // CSS token URL is resolved from runtime config so Swagger reflects the
  // environment (dev / test / prod) the backend is currently running in.
  const appConfig = app.get(AppConfigService);
  const cssTokenUrl = appConfig.cssTokenUrl;

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          // Swagger now calls a same-origin proxy route for token exchange.
          connectSrc: ["'self'"],
        },
      },
    }),
  );
  app.enableCors();
  app.set('trust proxy', 1);
  app.use(json({ limit: '50mb' }));
  app.use(urlencoded({ extended: true, limit: '50mb' }));
  app.enableShutdownHooks();
  app.setGlobalPrefix('api');
  app.useGlobalPipes(globalValidationPipe);

  // global filters
  app.useGlobalFilters(new AllExceptionsFilter());

  app.enableVersioning({
    type: VersioningType.URI,
    prefix: 'v',
  });

  // Records failed integration requests that ApiMetricsInterceptor never
  // sees, most importantly the 401 / 403 thrown by guards before interceptors run.
  const apiMetricsService = app.get(ApiMetricsService);
  for (const { prefix, route } of INTEGRATION_ROUTES) {
    app.use(prefix, createRouteFailureMetricsHandler(route, apiMetricsService));
  }

  // Same-origin proxy for the Act team's CSS OAuth2 Client Credentials token
  // exchange, so Swagger UI can call it without hitting CSS's CORS/CSP rules.
  app.use(
    SWAGGER_ACT_TOKEN_PROXY_PATH,
    createSwaggerActTokenProxyHandler(cssTokenUrl),
  );

  setupAdminSwagger(app, cssTokenUrl, SWAGGER_ACT_TOKEN_PROXY_PATH);

  return app;
}

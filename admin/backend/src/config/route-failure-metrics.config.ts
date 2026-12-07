import { Logger } from '@nestjs/common';
import {
  sanitizeContext,
  toExcerpt,
} from '@shared/api/external-call/external-call.sanitize';
import { ApiMetricsService } from '@shared/api/api-metrics/api-metrics.service';
import { NextFunction, Request, Response } from 'express';

export const INTEGRATION_REQUEST_FAILURE_LOG_TYPE =
  'integration_request_failure';

// Body fields worth logging to find the record again. Everything else in the
// body stays out of the logs.
const REQUEST_ID_FIELDS = [
  'rec_resource_id',
  'rec_resource_ids',
  'advisory_number',
  'application_guid',
  'status',
] as const;

const logger = new Logger('IntegrationRequest');

function pickRequestIds(body: unknown): Record<string, unknown> | undefined {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return undefined;
  }

  const picked: Record<string, unknown> = {};
  for (const field of REQUEST_ID_FIELDS) {
    const value = (body as Record<string, unknown>)[field];
    if (value !== undefined) picked[field] = value;
  }
  return Object.keys(picked).length ? sanitizeContext(picked) : undefined;
}

function errorMessageFrom(body: unknown): string | undefined {
  const message = (body as { message?: unknown } | undefined)?.message;
  return toExcerpt(message ?? body);
}

function logRouteFailure(
  route: string,
  req: Request,
  status: number,
  errorBody: unknown,
): void {
  // req.user is set by the passport strategy, so it's missing on 401s
  const user = (req as Request & { user?: Record<string, unknown> }).user;
  const entry = {
    message: `${route} request failed with ${status}`,
    logType: INTEGRATION_REQUEST_FAILURE_LOG_TYPE,
    route,
    method: req.method,
    path: req.originalUrl?.split('?')[0],
    status,
    clientId: user?.idir_username ?? user?.azp,
    requestIds: pickRequestIds(req.body),
    errorMessage: errorMessageFrom(errorBody),
  };

  if (status >= 500) {
    logger.error(entry);
  } else {
    logger.warn(entry);
  }
}

/**
 * Records 4xx / 5xx responses on an integration route as CloudWatch failure
 * metrics, and logs one line per failure with the reason.
 *
 * Plain Express middleware rather than a Nest enhancer: guards run before
 * interceptors, so ApiMetricsInterceptor never sees 401 / 403. 'finish' catches
 * those plus validation errors, handler errors and 404s on unmatched subpaths.
 */
export function createRouteFailureMetricsHandler(
  route: string,
  apiMetricsService: ApiMetricsService,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    // the exception filter writes the reason with res.json, keep a copy of it
    let errorBody: unknown;
    if (typeof res.json === 'function') {
      const originalJson = res.json.bind(res);
      res.json = ((body?: unknown) => {
        if (res.statusCode >= 400) errorBody = body;
        return originalJson(body);
      }) as Response['json'];
    }

    res.on('finish', () => {
      if (res.statusCode < 400) {
        return;
      }

      // A throw in a 'finish' listener becomes an uncaught exception.
      try {
        void apiMetricsService
          .publish(
            apiMetricsService.buildRouteFailureDatums(route, res.statusCode),
          )
          .catch(() => undefined);
      } catch {
        /* noop */
      }

      try {
        logRouteFailure(route, req, res.statusCode, errorBody);
      } catch {
        /* noop */
      }
    });

    next();
  };
}

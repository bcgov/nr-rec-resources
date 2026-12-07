import { HttpStatus, Logger } from '@nestjs/common';
import { ErrorTypes } from '../api-metrics/api-metrics.constants';
import type { ApiMetricsService } from '../api-metrics/api-metrics.service';
import {
  sanitizeContext,
  sanitizeUrl,
  toExcerpt,
} from './external-call.sanitize';

// logType lets Logs Insights pick these lines out from everything else
export const EXTERNAL_CALL_LOG_TYPE = 'external_call';

export enum ExternalIntegration {
  SNCSC = 'SNCSC',
  FOREST_CLIENT = 'ForestClient',
  ARCGIS = 'ArcGIS',
  BCGW = 'BCGW',
}

export interface ExternalCallMeta {
  integration: ExternalIntegration;
  operation: string;
  /** a few ids to find the record again, never the request body */
  context?: Record<string, unknown>;
}

export interface ExternalCallOptions extends ExternalCallMeta {
  method: string;
  url: string;
}

interface FailureDetails {
  errorType: ErrorTypes;
  status?: number;
  errorMessage?: string;
  errorCode?: string;
  responseExcerpt?: string;
  stack?: string;
}

const logger = new Logger('ExternalCall');

// set by ApiMetricsModule at startup, unset in unit tests so they only log
let metricsService: ApiMetricsService | undefined;

export function registerExternalCallMetrics(
  service: ApiMetricsService | undefined,
): void {
  metricsService = service;
}

function errorTypeForStatus(status: number): ErrorTypes {
  return status >= HttpStatus.INTERNAL_SERVER_ERROR
    ? ErrorTypes.SERVER
    : ErrorTypes.CLIENT;
}

function readStatus(result: unknown): number | undefined {
  const status = (result as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : undefined;
}

async function readFailedBody(result: unknown): Promise<string | undefined> {
  // fetch Response: read a clone so the caller can still read the body
  const response = result as { clone?: () => { text(): Promise<string> } };
  if (typeof response?.clone === 'function') {
    try {
      return toExcerpt(await response.clone().text());
    } catch {
      return undefined;
    }
  }
  return toExcerpt((result as { data?: unknown })?.data);
}

// Handles both fetch errors (TypeError with a cause, TimeoutError from
// AbortSignal.timeout) and axios errors (code + optional response).
function describeThrown(error: unknown): FailureDetails {
  const err = (error ?? {}) as {
    name?: string;
    message?: string;
    code?: string;
    stack?: string;
    cause?: { code?: string; message?: string };
    response?: { status?: number; data?: unknown };
  };

  const base = {
    errorMessage: err.cause?.message
      ? `${err.message} (${err.cause.message})`
      : err.message,
    errorCode: err.code ?? err.cause?.code,
    stack: err.stack,
  };

  const status = err.response?.status;
  if (typeof status === 'number') {
    return {
      ...base,
      errorType: errorTypeForStatus(status),
      status,
      responseExcerpt: toExcerpt(err.response?.data),
    };
  }

  const isTimeout =
    err.name === 'TimeoutError' ||
    err.name === 'AbortError' ||
    err.code === 'ECONNABORTED' ||
    err.code === 'ETIMEDOUT' ||
    err.cause?.code === 'UND_ERR_CONNECT_TIMEOUT';

  return {
    ...base,
    errorType: isTimeout ? ErrorTypes.TIMEOUT : ErrorTypes.NETWORK,
  };
}

function publishMetrics(
  options: ExternalCallOptions,
  durationMs: number,
  errorType?: ErrorTypes,
): void {
  if (!metricsService) return;
  try {
    void metricsService
      .publish(
        metricsService.buildExternalCallDatums(
          options.integration,
          options.operation,
          durationMs,
          errorType,
        ),
      )
      .catch(() => undefined);
  } catch {
    /* metrics must never break the call */
  }
}

/**
 * Wraps one request to an external system: logs before and after, and sends
 * count, latency and error metrics. The result or error is passed through
 * untouched, so callers keep their own error handling.
 *
 * A resolved result with status >= 400 (fetch doesn't throw on those) is
 * logged and counted as a failure too.
 */
export async function trackExternalCall<T>(
  options: ExternalCallOptions,
  call: () => Promise<T>,
): Promise<T> {
  const logFields = {
    logType: EXTERNAL_CALL_LOG_TYPE,
    integration: options.integration,
    operation: options.operation,
    method: options.method.toUpperCase(),
    url: sanitizeUrl(options.url),
    ...(options.context && { context: sanitizeContext(options.context) }),
  };
  const label = `${options.integration} ${options.operation}`;

  logger.debug({ message: `${label} started`, ...logFields });

  const start = Date.now();
  const logFailure = (durationMs: number, failure: FailureDetails) => {
    const { stack, ...details } = failure;
    logger.error(
      {
        message: `${label} failed`,
        ...logFields,
        outcome: 'failure',
        durationMs,
        ...details,
      },
      stack,
    );
    publishMetrics(options, durationMs, failure.errorType);
  };

  let result: T;
  try {
    result = await call();
  } catch (error) {
    logFailure(Date.now() - start, describeThrown(error));
    throw error;
  }

  const durationMs = Date.now() - start;
  const status = readStatus(result);

  if (status !== undefined && status >= HttpStatus.BAD_REQUEST) {
    logFailure(durationMs, {
      errorType: errorTypeForStatus(status),
      status,
      responseExcerpt: await readFailedBody(result),
    });
    return result;
  }

  logger.log({
    message: `${label} succeeded`,
    ...logFields,
    outcome: 'success',
    status,
    durationMs,
  });
  publishMetrics(options, durationMs);

  return result;
}

/** `fetch` with tracking. Same signature as fetch plus the tracking meta. */
export function trackedFetch(
  url: string,
  init: RequestInit | undefined,
  meta: ExternalCallMeta,
): Promise<Response> {
  return trackExternalCall(
    { ...meta, method: init?.method ?? 'GET', url },
    () => fetch(url, init),
  );
}

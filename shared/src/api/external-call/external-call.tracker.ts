import { HttpStatus, Logger } from '@nestjs/common';
import { ErrorTypes } from '../api-metrics/api-metrics.constants';
import type { ApiMetricsService } from '../api-metrics/api-metrics.service';
import {
  sanitizeContext,
  sanitizeUrl,
  toExcerpt,
} from './external-call.sanitize';

// lets Logs Insights filter for these lines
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
  /** a few ids to find the record again, not the entire request body */
  context?: Record<string, unknown>;
}

export interface ExternalCallOptions extends ExternalCallMeta {
  method: string;
  url: string;
}

interface Failure {
  errorType: ErrorTypes;
  status?: number;
  errorMessage?: string;
  errorCode?: string;
  responseExcerpt?: string;
}

const logger = new Logger('ExternalCall');

// set by ApiMetricsModule at startup, unset in tests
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

// works for both fetch and axios errors
function describeError(error: any): Failure {
  const status = error?.response?.status;
  const isTimeout =
    error?.name === 'TimeoutError' ||
    error?.code === 'ECONNABORTED' ||
    error?.code === 'ETIMEDOUT' ||
    error?.cause?.code === 'UND_ERR_CONNECT_TIMEOUT';

  let errorType = ErrorTypes.NETWORK;
  if (typeof status === 'number') {
    errorType = errorTypeForStatus(status);
  } else if (isTimeout) {
    errorType = ErrorTypes.TIMEOUT;
  }

  // fetch puts the real reason in the cause
  let errorMessage = error?.message;
  if (error?.cause?.message) {
    errorMessage = `${errorMessage} (${error.cause.message})`;
  }

  return {
    errorType,
    status,
    errorMessage,
    errorCode: error?.code ?? error?.cause?.code,
    responseExcerpt: toExcerpt(error?.response?.data),
  };
}

function publishMetrics(
  options: ExternalCallOptions,
  durationMs: number,
  errorType?: ErrorTypes,
): void {
  try {
    const datums = metricsService?.buildExternalCallDatums(
      options.integration,
      options.operation,
      durationMs,
      errorType,
    );
    if (datums) void metricsService?.publish(datums).catch(() => undefined);
  } catch {
    // metrics must never break the call
  }
}

/**
 * Logs and records metrics for one external call. Results and errors pass
 * through untouched. fetch doesn't throw on 4xx/5xx, so those count as failures.
 */
export async function trackExternalCall<T>(
  options: ExternalCallOptions,
  call: () => Promise<T>,
): Promise<T> {
  const label = `${options.integration} ${options.operation}`;
  const fields = {
    logType: EXTERNAL_CALL_LOG_TYPE,
    integration: options.integration,
    operation: options.operation,
    method: options.method.toUpperCase(),
    url: sanitizeUrl(options.url),
    details: options.context && sanitizeContext(options.context),
  };

  const fail = (durationMs: number, failure: Failure, stack?: string) => {
    logger.error(
      {
        message: `${label} failed`,
        ...fields,
        outcome: 'failure',
        durationMs,
        ...failure,
      },
      stack,
    );
    publishMetrics(options, durationMs, failure.errorType);
  };

  logger.debug({ message: `${label} started`, ...fields });
  const start = Date.now();

  let result: T;
  try {
    result = await call();
  } catch (error) {
    fail(Date.now() - start, describeError(error), (error as Error)?.stack);
    throw error;
  }

  const durationMs = Date.now() - start;
  const status = (result as { status?: number })?.status;

  if (typeof status === 'number' && status >= HttpStatus.BAD_REQUEST) {
    // read a clone so the caller can still read the body
    const body = await (result as unknown as Response)
      .clone?.()
      .text()
      .catch(() => undefined);
    fail(durationMs, {
      errorType: errorTypeForStatus(status),
      status,
      responseExcerpt: toExcerpt(body),
    });
    return result;
  }

  logger.log({
    message: `${label} succeeded`,
    ...fields,
    outcome: 'success',
    status,
    durationMs,
  });
  publishMetrics(options, durationMs);
  return result;
}

/** fetch, but tracked */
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

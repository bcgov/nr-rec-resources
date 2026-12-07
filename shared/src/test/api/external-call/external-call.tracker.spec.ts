import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorTypes } from '@shared/api/api-metrics/api-metrics.constants';
import {
  EXTERNAL_CALL_LOG_TYPE,
  ExternalIntegration,
  registerExternalCallMetrics,
  trackExternalCall,
  trackedFetch,
} from '@shared/api/external-call/external-call.tracker';

const META = {
  integration: ExternalIntegration.SNCSC,
  operation: 'createStatusRequest',
};

function createMetricsService() {
  return {
    publish: vi.fn().mockResolvedValue(undefined),
    buildExternalCallDatums: vi.fn(() => [{ MetricName: 'x' }]),
  };
}

describe('trackExternalCall', () => {
  let metrics: ReturnType<typeof createMetricsService>;
  let logSpy: ReturnType<typeof vi.spyOn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    metrics = createMetricsService();
    registerExternalCallMetrics(metrics as any);
    logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    errorSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => {});
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    registerExternalCallMetrics(undefined);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('logs and counts a successful call, and returns the response untouched', async () => {
    const response = new Response('{"ok":true}', { status: 200 });
    fetchMock.mockResolvedValue(response);

    const result = await trackedFetch(
      'https://sncsc.example/statusRequests',
      { method: 'POST' },
      { ...META, context: { applicationGUID: 'abc' } },
    );

    expect(result).toBe(response);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://sncsc.example/statusRequests',
      { method: 'POST' },
    );
    expect(logSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        logType: EXTERNAL_CALL_LOG_TYPE,
        integration: 'SNCSC',
        operation: 'createStatusRequest',
        method: 'POST',
        outcome: 'success',
        status: 200,
        durationMs: expect.any(Number),
        context: { applicationGUID: 'abc' },
      }),
    );
    expect(errorSpy).not.toHaveBeenCalled();
    expect(metrics.buildExternalCallDatums).toHaveBeenCalledWith(
      'SNCSC',
      'createStatusRequest',
      expect.any(Number),
      undefined,
    );
    expect(metrics.publish).toHaveBeenCalledTimes(1);
  });

  it('treats a 5xx response as a server error and keeps the body readable', async () => {
    fetchMock.mockResolvedValue(
      new Response('upstream exploded', { status: 503 }),
    );

    const result = await trackedFetch('https://x.example', undefined, META);

    expect(await result.text()).toBe('upstream exploded');
    expect(errorSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        outcome: 'failure',
        status: 503,
        errorType: ErrorTypes.SERVER,
        responseExcerpt: 'upstream exploded',
      }),
      undefined,
    );
    expect(metrics.buildExternalCallDatums).toHaveBeenCalledWith(
      'SNCSC',
      'createStatusRequest',
      expect.any(Number),
      ErrorTypes.SERVER,
    );
  });

  it('treats a 4xx response as a client error', async () => {
    fetchMock.mockResolvedValue(new Response('bad', { status: 400 }));

    await trackedFetch('https://x.example', undefined, META);

    expect(errorSpy).toHaveBeenCalledWith(
      expect.objectContaining({ errorType: ErrorTypes.CLIENT, status: 400 }),
      undefined,
    );
  });

  it('classifies a timeout and rethrows the original error', async () => {
    const timeoutError = Object.assign(new Error('aborted'), {
      name: 'TimeoutError',
    });
    fetchMock.mockRejectedValue(timeoutError);

    await expect(
      trackedFetch('https://x.example', undefined, META),
    ).rejects.toBe(timeoutError);

    expect(errorSpy).toHaveBeenCalledWith(
      expect.objectContaining({ errorType: ErrorTypes.TIMEOUT }),
      timeoutError.stack,
    );
  });

  it('classifies a connection failure as a network error with its code', async () => {
    const networkError = Object.assign(new TypeError('fetch failed'), {
      cause: { code: 'ECONNREFUSED', message: 'connect ECONNREFUSED' },
    });
    fetchMock.mockRejectedValue(networkError);

    await expect(
      trackedFetch('https://x.example', undefined, META),
    ).rejects.toBe(networkError);

    expect(errorSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        errorType: ErrorTypes.NETWORK,
        errorCode: 'ECONNREFUSED',
        errorMessage: 'fetch failed (connect ECONNREFUSED)',
      }),
      networkError.stack,
    );
  });

  it('reads status and body from axios-style errors', async () => {
    const axiosError = Object.assign(new Error('Request failed'), {
      response: { status: 502, data: { message: 'bad gateway' } },
    });

    await expect(
      trackExternalCall(
        { ...META, method: 'get', url: 'https://x.example' },
        () => Promise.reject(axiosError),
      ),
    ).rejects.toBe(axiosError);

    expect(errorSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'GET',
        status: 502,
        errorType: ErrorTypes.SERVER,
        responseExcerpt: '{"message":"bad gateway"}',
      }),
      axiosError.stack,
    );
  });

  it('classifies an axios timeout by its code', async () => {
    const axiosTimeout = Object.assign(new Error('timeout'), {
      code: 'ECONNABORTED',
    });

    await expect(
      trackExternalCall(
        { ...META, method: 'GET', url: 'https://x.example' },
        () => Promise.reject(axiosTimeout),
      ),
    ).rejects.toBe(axiosTimeout);

    expect(errorSpy).toHaveBeenCalledWith(
      expect.objectContaining({ errorType: ErrorTypes.TIMEOUT }),
      axiosTimeout.stack,
    );
  });

  it('redacts secrets in the url and context', async () => {
    fetchMock.mockResolvedValue(new Response('', { status: 200 }));

    await trackedFetch('https://x.example/q?api_key=shh&id=1', undefined, {
      ...META,
      context: { client_secret: 'shh', id: 1 },
    });

    const logged = logSpy.mock.calls[0]![0] as Record<string, unknown>;
    expect(logged.url).toBe('https://x.example/q?api_key=[redacted]&id=1');
    expect(logged.context).toEqual({ client_secret: '[redacted]', id: 1 });
  });

  it('still works when metrics are not registered or fail', async () => {
    registerExternalCallMetrics(undefined);
    fetchMock.mockResolvedValue(new Response('', { status: 200 }));
    await expect(
      trackedFetch('https://x.example', undefined, META),
    ).resolves.toBeInstanceOf(Response);

    metrics.buildExternalCallDatums.mockImplementation(() => {
      throw new Error('boom');
    });
    registerExternalCallMetrics(metrics as any);
    await expect(
      trackedFetch('https://x.example', undefined, META),
    ).resolves.toBeInstanceOf(Response);
  });
});

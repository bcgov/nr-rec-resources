import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Logger } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import {
  createRouteFailureMetricsHandler,
  INTEGRATION_REQUEST_FAILURE_LOG_TYPE,
} from '@/config/route-failure-metrics.config';

const ROUTE = 'act/advisories';

function createRes(statusCode: number): Response {
  const res = new EventEmitter() as EventEmitter & Response;
  res.statusCode = statusCode;
  return res;
}

function createService() {
  return {
    publish: vi.fn().mockResolvedValue(undefined),
    buildRouteFailureDatums: vi.fn(() => [
      { MetricName: 'RequestFailureCount' },
    ]),
  };
}

describe('createRouteFailureMetricsHandler', () => {
  let apiMetricsService: ReturnType<typeof createService>;
  let next: NextFunction;

  beforeEach(() => {
    vi.clearAllMocks();
    apiMetricsService = createService();
    next = vi.fn();
  });

  function run(statusCode: number) {
    const handler = createRouteFailureMetricsHandler(
      ROUTE,
      apiMetricsService as any,
    );
    const res = createRes(statusCode);
    handler({} as Request, res, next);
    return res;
  }

  it('always calls next synchronously', () => {
    run(200);

    expect(next).toHaveBeenCalledTimes(1);
  });

  it('does not publish before the response finishes', () => {
    run(500);

    expect(apiMetricsService.publish).not.toHaveBeenCalled();
  });

  it('does not publish for a successful response', () => {
    const res = run(201);
    res.emit('finish');

    expect(apiMetricsService.publish).not.toHaveBeenCalled();
  });

  it('publishes for a 4xx response', () => {
    const res = run(401);
    res.emit('finish');

    expect(apiMetricsService.buildRouteFailureDatums).toHaveBeenCalledWith(
      ROUTE,
      401,
    );
    expect(apiMetricsService.publish).toHaveBeenCalledTimes(1);
  });

  it('publishes for a 5xx response', () => {
    const res = run(503);
    res.emit('finish');

    expect(apiMetricsService.buildRouteFailureDatums).toHaveBeenCalledWith(
      ROUTE,
      503,
    );
    expect(apiMetricsService.publish).toHaveBeenCalledTimes(1);
  });

  it('does not throw when publish rejects', () => {
    apiMetricsService.publish.mockRejectedValue(new Error('cloudwatch down'));
    const res = run(500);

    expect(() => res.emit('finish')).not.toThrow();
  });

  it('does not throw when building the datums fails', () => {
    apiMetricsService.buildRouteFailureDatums.mockImplementation(() => {
      throw new Error('unexpected');
    });
    const res = run(400);

    expect(() => res.emit('finish')).not.toThrow();
    expect(apiMetricsService.publish).not.toHaveBeenCalled();
  });

  describe('failure logging', () => {
    let warnSpy: ReturnType<typeof vi.spyOn>;
    let errorSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
      errorSpy = vi
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => {});
    });

    afterEach(() => {
      warnSpy.mockRestore();
      errorSpy.mockRestore();
    });

    function runWithJson(req: Partial<Request>, statusCode: number) {
      const handler = createRouteFailureMetricsHandler(
        ROUTE,
        apiMetricsService as any,
      );
      const res = createRes(statusCode);
      res.json = vi.fn().mockReturnValue(res) as any;
      handler(req as Request, res, next);
      return res;
    }

    it('logs the reason, caller and record ids for a 4xx as a warning', () => {
      const res = runWithJson(
        {
          method: 'PUT',
          originalUrl: '/api/v1/act/advisories/REC1/5?x=1',
          body: {
            rec_resource_id: 'REC1',
            advisory_number: 5,
            description: 'not logged',
          },
          user: { idir_username: 'act-service' },
        } as Partial<Request>,
        400,
      );

      res.json({ message: ['advisory_number must be positive'] });
      res.emit('finish');

      expect(warnSpy).toHaveBeenCalledWith({
        message: 'act/advisories request failed with 400',
        logType: INTEGRATION_REQUEST_FAILURE_LOG_TYPE,
        route: ROUTE,
        method: 'PUT',
        path: '/api/v1/act/advisories/REC1/5',
        status: 400,
        clientId: 'act-service',
        requestIds: { rec_resource_id: 'REC1', advisory_number: 5 },
        errorMessage: '["advisory_number must be positive"]',
      });
      expect(errorSpy).not.toHaveBeenCalled();
    });

    it('logs a 5xx as an error', () => {
      const res = runWithJson({ method: 'POST' }, 500);
      res.json({ message: 'Internal server error' });
      res.emit('finish');

      expect(errorSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 500,
          errorMessage: 'Internal server error',
        }),
      );
    });

    it('does not log a successful response', () => {
      const res = runWithJson({ method: 'POST' }, 201);
      res.json({ ok: true });
      res.emit('finish');

      expect(warnSpy).not.toHaveBeenCalled();
      expect(errorSpy).not.toHaveBeenCalled();
    });

    it('still passes the body through to the original res.json', () => {
      const res = createRes(400);
      const originalJson = vi.fn().mockReturnValue(res);
      res.json = originalJson as any;
      createRouteFailureMetricsHandler(ROUTE, apiMetricsService as any)(
        {} as Request,
        res,
        next,
      );

      res.json({ message: 'nope' });

      expect(originalJson).toHaveBeenCalledWith({ message: 'nope' });
    });
  });
});

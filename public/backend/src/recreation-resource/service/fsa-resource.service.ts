import { HttpException, Injectable } from '@nestjs/common';
import {
  ExternalIntegration,
  trackExternalCall,
} from '@shared/api/external-call/external-call.tracker';
import { ClientAPIService } from 'src/service/fsa-resources';
import { AppConfigService } from 'src/app-config/app-config.service';
import { TimeoutError, lastValueFrom, timeout } from 'rxjs';

@Injectable()
export class FsaResourceService {
  private static readonly LOOKUP_TIMEOUT_MS = 5000;

  constructor(
    private readonly clientApiService: ClientAPIService,
    private readonly appConfig: AppConfigService,
  ) {}

  async findByClientNumber(id: string) {
    const request = this.clientApiService
      .findByClientNumber(id, this.appConfig.forestClientApiKey)
      .pipe(timeout(FsaResourceService.LOOKUP_TIMEOUT_MS));

    try {
      const response = await trackExternalCall(
        {
          integration: ExternalIntegration.FOREST_CLIENT,
          operation: 'findClientByClientNumber',
          method: 'GET',
          url: `${this.appConfig.forestClientApiUrl}/api/clients/findByClientNumber/${encodeURIComponent(id)}`,
        },
        () => lastValueFrom(request),
      );
      return response.data;
    } catch (err: any) {
      if (err instanceof TimeoutError) {
        throw new HttpException('Forest Client API request timed out', 504);
      }

      if (err instanceof HttpException) {
        throw err;
      }

      const status =
        typeof err?.status === 'number'
          ? err.status
          : (err?.response?.status ?? 502);
      const payload =
        err?.response?.data ?? 'Failed to fetch site operator details';
      throw new HttpException(payload, status);
    }
  }
}

import { LoggerService } from '@nestjs/common';
import { createAppLogger } from '@shared/api/logging/app-logger';

export const customLogger: LoggerService = createAppLogger();

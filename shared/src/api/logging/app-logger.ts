import { LoggerService } from '@nestjs/common';
import { WinstonModule } from 'nest-winston';
import { ClsServiceManager } from 'nestjs-cls';
import * as winston from 'winston';

const { combine, timestamp, json, printf, colorize } = winston.format;

function isLocal(): boolean {
  const appEnv = process.env.APP_ENV?.trim().toLowerCase();
  return !appEnv || appEnv === 'local';
}

const addRequestId = winston.format((info) => {
  const cls = ClsServiceManager.getClsService();
  info.requestId = cls?.getId?.() || 'no-reqid';
  return info;
});

// nest-winston always sends errors with `stack: [trace]`, so it's `[undefined]`
// when no trace was given
const flattenStack = winston.format((info) => {
  if (Array.isArray(info.stack)) {
    const [stack] = info.stack;
    if (stack) {
      info.stack = stack;
    } else {
      delete info.stack;
    }
  }
  return info;
});

// One JSON object per line, so Logs Insights picks up every field on its own
const deployedFormat = combine(
  timestamp(),
  addRequestId(),
  flattenStack(),
  json(),
);

const localFormat = combine(
  timestamp({ format: 'YYYY-MM-DD hh:mm:ss.SSS' }),
  addRequestId(),
  flattenStack(),
  colorize({ level: true }),
  printf((info) => {
    const { level, message, timestamp, requestId, context, stack, ...meta } =
      info;
    const contextText = context ? ` [${String(context)}]` : '';
    const metaText = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
    const stackText = stack ? `\n${String(stack)}` : '';
    return `[${String(timestamp)}] [${level}] [req:${String(requestId)}]${contextText} ${String(message)}${metaText}${stackText}`;
  }),
);

/**
 * App-wide Nest logger. JSON when deployed, readable text locally.
 * Deployed envs log at info unless LOG_LEVEL says otherwise.
 */
export function createAppLogger(): LoggerService {
  const local = isLocal();

  return WinstonModule.createLogger({
    transports: [
      new winston.transports.Console({
        level: process.env.LOG_LEVEL?.trim() || (local ? 'silly' : 'info'),
        format: local ? localFormat : deployedFormat,
      }),
    ],
    exitOnError: false,
  });
}

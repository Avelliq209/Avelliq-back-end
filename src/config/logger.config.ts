import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Params } from 'nestjs-pino';

import { NodeEnvironment } from './environment';

const REQUEST_ID_HEADER = 'x-request-id';
const SAFE_REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;

function resolveRequestId(request: IncomingMessage, response: ServerResponse) {
  const incoming = request.headers[REQUEST_ID_HEADER];
  const requestId =
    typeof incoming === 'string' && SAFE_REQUEST_ID.test(incoming)
      ? incoming
      : randomUUID();
  response.setHeader(REQUEST_ID_HEADER, requestId);
  return requestId;
}

export function buildLoggerConfig(environment: NodeEnvironment): Params {
  const isDevelopment = environment === NodeEnvironment.Development;

  return {
    pinoHttp: {
      level: isDevelopment ? 'debug' : 'info',
      genReqId: resolveRequestId,
      redact: {
        paths: [
          'req.headers.cookie',
          'req.headers.authorization',
          'res.headers["set-cookie"]',
        ],
        censor: '[redacted]',
      },
      autoLogging: { ignore: (request) => request.url === '/health' },
      transport: isDevelopment
        ? { target: 'pino-pretty', options: { singleLine: true } }
        : undefined,
    },
  };
}

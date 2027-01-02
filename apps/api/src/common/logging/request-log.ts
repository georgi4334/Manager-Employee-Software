import { randomUUID } from 'node:crypto';
import type { Options } from 'pino-http';
import type { Env } from '../../config/env.js';
import { redactUrl } from './redact-url.js';

const REQUEST_ID_PATTERN = /^[\w-]{8,64}$/;

type LogMethod = NonNullable<NonNullable<Options['hooks']>['logMethod']>;

/** The settings of the request log: structured JSON with request ids, and no secrets or personal data (GDPR). */
export function requestLogOptions(
  env: Pick<Env, 'LOG_LEVEL' | 'NODE_ENV'>,
  onLog: (args: Parameters<LogMethod>[0], level: number) => void,
): Options {
  return {
    level: env.LOG_LEVEL,
    // Every logged error becomes an alert, in one place (docs/adr/0048-backups-and-error-alerts.md).
    hooks: {
      logMethod(args, method, level) {
        onLog(args, level);
        method.apply(this, args);
      },
    },
    transport: env.NODE_ENV === 'development' ? { target: 'pino-pretty' } : undefined,
    // Accept a well-formed id from a proxy/client, otherwise generate one; always echo it back.
    genReqId: (req, res) => {
      const incoming = req.headers['x-request-id'];
      const id =
        typeof incoming === 'string' && REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID();
      res.setHeader('x-request-id', id);
      return id;
    },
    // One-time links, OAuth codes and the calendar link travel in addresses; mask them in logged URLs.
    serializers: {
      // The parsed query and the path parameters would repeat the URL's values unmasked, so they are left out.
      req: ({ query, params, ...req }: { url?: string; query?: unknown; params?: unknown }) => ({
        ...req,
        url: req.url ? redactUrl(req.url) : req.url,
      }),
    },
    // GDPR: never log credentials or cookies.
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
        'req.body.password',
      ],
      censor: '[redacted]',
    },
  };
}

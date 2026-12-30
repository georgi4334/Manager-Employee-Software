/**
 * What an error alert may say (docs/adr/0048-backups-and-error-alerts.md). Built from an allow-list: the error's class
 * and code, its place in our code, our own fixed log text and technical ids. Never the error's message (database errors
 * quote values), a request's content or anybody's id.
 */
export interface AlertInput {
  error: unknown;
  /** Our fixed log text, never built from values (test/alert-texts.test.ts checks the log calls). */
  text: string;
  level?: 'error' | 'fatal';
  /** The class that logged it. */
  logger?: unknown;
  /** The other fields of the log line; only the ones in TAGS are read. */
  fields?: Record<string, unknown>;
}

export interface AlertRelease {
  environment: string;
  release: string | null;
}

export interface AlertFrame {
  filename: string;
  function?: string;
  lineno?: number;
  colno?: number;
  in_app: boolean;
}

interface AlertException {
  type: string;
  value: string;
  stacktrace?: { frames: AlertFrame[] };
}

export interface AlertEvent {
  event_id: string;
  timestamp: number;
  platform: 'node';
  level: 'error' | 'fatal';
  logger?: string;
  environment: string;
  release?: string;
  tags: Record<string, string>;
  exception: { values: AlertException[] };
}

const CLASS_NAME = /^[A-Za-z_$][\w$]{0,79}$/;
const CODE = /^[A-Z0-9_]{2,40}$/;
/** A frame at the end of a stack: `at fn (file:line:column)` or `at file:line:column`. */
const FRAME = /^\s*at (?:(?:async )?(.+?) \()?(.+?):(\d+):(\d+)\)?$/;
const FUNCTION = /^[\w$.<>#[\] ]{1,120}$/;
const MAX_CAUSES = 3;
const MAX_FRAMES = 50;

/** Log fields that may become a tag, each only in the shape we write it in. */
const TAGS: Record<string, { tag: string; pattern: RegExp }> = {
  requestId: { tag: 'request_id', pattern: /^[\w-]{8,64}$/ },
  route: { tag: 'route', pattern: /^[A-Z]{3,7} \/[\w\-/:.*{}]{0,200}$/ },
  step: { tag: 'step', pattern: /^\w{1,40}$/ },
  job: { tag: 'job', pattern: /^\w{1,40}$/ },
  // Names of environment variables (never their values), for a start that failed on the configuration.
  variables: { tag: 'variables', pattern: /^[A-Z0-9_ ]{1,200}$/ },
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

function typeOf(error: unknown): string {
  const name = isObject(error) ? error['name'] : undefined;
  return typeof name === 'string' && CLASS_NAME.test(name) ? name : 'Error';
}

/** `P2010`, `ECONNREFUSED`, `HTTP_403`, a Postgres code such as `23505`; `undefined` for anything else. */
function codeOf(error: unknown): string | undefined {
  if (!isObject(error)) return undefined;
  for (const code of [error['code'], error['originalCode']]) {
    if (typeof code === 'string' && CODE.test(code)) return code;
  }
  return undefined;
}

/** A path without the machine it is on, or `null` when it is not one of ours, a package's or Node's. */
function fileName(path: string): string | null {
  if (/^node:[\w/]+$/.test(path)) return path;
  const file = path.replaceAll('\\', '/').replace(/[?#].*$/, '');
  const packageAt = file.lastIndexOf('/node_modules/');
  if (packageAt >= 0) return file.slice(packageAt + 1);
  return /\/((?:apps|packages)\/[\w.@/-]+)$/.exec(file)?.[1] ?? null;
}

/** The frames of a stack, oldest first. The part before them repeats the message, so it is dropped first. */
export function stackFrames(error: unknown): AlertFrame[] {
  if (!(error instanceof Error) || typeof error.stack !== 'string') return [];
  const at = error.message ? error.stack.indexOf(error.message) : -1;
  const lines = error.stack.slice(at < 0 ? 0 : at + error.message.length).split('\n');
  const frames: AlertFrame[] = [];
  for (const line of lines) {
    const match = FRAME.exec(line);
    const filename = match ? fileName(match[2]!) : null;
    if (!match || !filename) continue;
    const name = match[1];
    frames.push({
      filename,
      ...(name && FUNCTION.test(name) && { function: name }),
      lineno: Number(match[3]),
      colno: Number(match[4]),
      in_app: !filename.startsWith('node'),
    });
    if (frames.length === MAX_FRAMES) break;
  }
  return frames.reverse();
}

function exceptionOf(error: unknown, value: string): AlertException {
  const frames = stackFrames(error);
  return { type: typeOf(error), value, ...(frames.length > 0 && { stacktrace: { frames } }) };
}

export function buildAlertEvent(
  input: AlertInput,
  { environment, release }: AlertRelease,
  now: Date,
  id: string,
): AlertEvent {
  const tags: Record<string, string> = {};
  for (const [field, { tag, pattern }] of Object.entries(TAGS)) {
    const value = input.fields?.[field];
    if (typeof value === 'string' && pattern.test(value)) tags[tag] = value;
  }

  // Sentry wants the root cause first and what we caught last.
  const values = [exceptionOf(input.error, input.text)];
  let code = codeOf(input.error);
  let cause = isObject(input.error) ? input.error['cause'] : undefined;
  for (let i = 0; i < MAX_CAUSES && isObject(cause); i++) {
    code ??= codeOf(cause);
    values.unshift(exceptionOf(cause, codeOf(cause) ?? ''));
    cause = cause['cause'];
  }
  if (code) tags['code'] = code;

  const logger = input.logger;
  return {
    event_id: id,
    timestamp: now.getTime() / 1000,
    platform: 'node',
    level: input.level ?? 'error',
    ...(typeof logger === 'string' && CLASS_NAME.test(logger) && { logger }),
    environment,
    ...(release && { release }),
    tags,
    exception: { values },
  };
}

/** Same class, same text, same place in the code: the same error. */
export function alertKey(event: AlertEvent): string {
  const error = event.exception.values.at(-1);
  const place = error?.stacktrace?.frames.findLast((frame) => frame.in_app);
  return [error?.type, error?.value, event.tags['code'], place?.filename, place?.lineno].join('|');
}

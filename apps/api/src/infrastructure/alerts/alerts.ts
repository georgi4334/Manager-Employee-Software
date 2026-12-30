import { randomUUID } from 'node:crypto';
import { Logger, type OnApplicationShutdown } from '@nestjs/common';
import type { SentryDsn } from '../../config/sentry-dsn.js';
import {
  alertKey,
  buildAlertEvent,
  type AlertEvent,
  type AlertInput,
  type AlertRelease,
} from './alert-event.js';

const TIMEOUT_MS = 5_000;
const MINUTE_MS = 60_000;
/** The same error is sent once in this time; Sentry counts and groups what comes later. */
const REPEAT_MS = 10 * MINUTE_MS;
const WINDOW_MS = 60 * MINUTE_MS;
/** A broken database makes every request fail: enough to see it, far from using up the free plan. */
const MAX_PER_WINDOW = 30;
/** pino's number for `error`; `fatal` is 60. */
const ERROR_LEVEL = 50;
const FATAL_LEVEL = 60;

/** A regular job that Sentry expects to hear from; it alerts when the check-in stays away. */
export interface Monitor {
  slug: string;
  /** When it is expected (UTC). */
  crontab: string;
  marginMinutes: number;
}

/**
 * Error alerts to Sentry in the EU region (docs/adr/0048-backups-and-error-alerts.md), with an own small sender instead
 * of the SDK: only what `buildAlertEvent` allows leaves the server. Nothing here throws or makes anybody wait, and
 * without a DSN nothing happens at all.
 */
export class Alerts implements OnApplicationShutdown {
  private readonly logger = new Logger(Alerts.name);
  private readonly pending = new Set<Promise<void>>();
  private readonly lastSent = new Map<string, number>();
  private windowStart = 0;
  private sentInWindow = 0;
  private pausedUntil = 0;
  private lastComplaint = 0;

  constructor(
    private readonly dsn: SentryDsn | null,
    private readonly release: AlertRelease,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly clock: () => number = Date.now,
  ) {}

  get enabled(): boolean {
    return this.dsn !== null;
  }

  /**
   * pino calls this for every log line (`logMethod` hook in AppModule). Lines at `error` or above that carry the logging
   * class (`context`) and an `err` become an alert; pino-http's own line about the same failed request has no class.
   */
  fromLog(args: readonly unknown[], level: number): void {
    if (!this.enabled || level < ERROR_LEVEL) return;
    const [fields, text] = args;
    if (typeof fields !== 'object' || fields === null) return;
    const { err, context, ...rest } = fields as Record<string, unknown>;
    if (err === undefined || typeof context !== 'string') return;
    this.report({
      error: err,
      text: typeof text === 'string' ? text : 'Unexpected error',
      level: level >= FATAL_LEVEL ? 'fatal' : 'error',
      logger: context,
      fields: rest,
    });
  }

  report(input: AlertInput): void {
    if (!this.enabled) return;
    try {
      const now = this.clock();
      const id = randomUUID().replaceAll('-', '');
      const event = buildAlertEvent(input, this.release, new Date(now), id);
      if (this.allowed(event, now)) this.send('event', event, id);
    } catch {
      this.complain('Could not build an error alert');
    }
  }

  /** Says that a regular job is done; the first check-in creates the monitor. */
  checkIn({ slug, crontab, marginMinutes }: Monitor): void {
    if (!this.enabled || this.clock() < this.pausedUntil) return;
    this.send('check_in', {
      check_in_id: randomUUID().replaceAll('-', ''),
      monitor_slug: slug,
      status: 'ok',
      environment: this.release.environment,
      ...(this.release.release && { release: this.release.release }),
      monitor_config: {
        schedule: { type: 'crontab', value: crontab },
        checkin_margin: marginMinutes,
        timezone: 'UTC',
      },
    });
  }

  /** Waits for what is on its way, at most `timeoutMs`; for a process that is about to end. */
  async flush(timeoutMs = TIMEOUT_MS): Promise<void> {
    if (this.pending.size === 0) return;
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, timeoutMs);
    });
    await Promise.race([Promise.all(this.pending), timeout]);
    clearTimeout(timer);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.flush();
  }

  private allowed(event: AlertEvent, now: number): boolean {
    if (now < this.pausedUntil) return false;
    for (const [key, at] of this.lastSent) {
      if (now - at >= REPEAT_MS) this.lastSent.delete(key);
    }
    const key = alertKey(event);
    if (this.lastSent.has(key)) return false;
    if (now - this.windowStart >= WINDOW_MS) {
      this.windowStart = now;
      this.sentInWindow = 0;
    }
    if (this.sentInWindow >= MAX_PER_WINDOW) return false;
    this.sentInWindow += 1;
    this.lastSent.set(key, now);
    return true;
  }

  private send(type: 'event' | 'check_in', payload: object, eventId?: string): void {
    const sending = this.post(type, payload, eventId)
      .catch(() => this.complain('Could not reach the alert service'))
      .finally(() => this.pending.delete(sending));
    this.pending.add(sending);
  }

  private async post(type: string, payload: object, eventId?: string): Promise<void> {
    const { key, host, projectId } = this.dsn!;
    const header = { ...(eventId && { event_id: eventId }), sent_at: new Date().toISOString() };
    const response = await this.fetchImpl(`https://${host}/api/${projectId}/envelope/`, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-sentry-envelope',
        'x-sentry-auth': `Sentry sentry_version=7, sentry_client=intime-alerts/1.0, sentry_key=${key}`,
      },
      body: [header, { type }, payload].map((part) => JSON.stringify(part)).join('\n'),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await response.body?.cancel();
    if (response.ok) return;
    if (response.status === 429) {
      const seconds = Number(response.headers.get('retry-after'));
      this.pausedUntil = this.clock() + (seconds > 0 ? seconds * 1000 : MINUTE_MS);
    }
    this.complain(`The alert service answered HTTP ${response.status}`);
  }

  /** A warning, never an error: an error would come back here. */
  private complain(message: string): void {
    const now = this.clock();
    if (this.lastComplaint > 0 && now - this.lastComplaint < REPEAT_MS) return;
    this.lastComplaint = now;
    this.logger.warn(message);
  }
}

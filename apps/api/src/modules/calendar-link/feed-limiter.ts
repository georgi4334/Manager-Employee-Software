import { Injectable } from '@nestjs/common';

/** How often one address is answered per hour. Calendars look every few hours; some can be told to look every minute. */
export const MAX_READS = 12;
const WINDOW_MS = 60 * 60_000;
const MAX_ENTRIES = 10_000;

/**
 * Counts the looks at each address before the database is asked, so an eager calendar cannot keep a free-tier database
 * awake (docs/adr/0054-calendar-link.md). In memory: the free tier runs a single API instance.
 */
@Injectable()
export class FeedLimiter {
  private readonly reads = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  /** Counts one look. Null when it may be answered, else the seconds to wait. */
  take(tokenHash: string): number | null {
    const now = this.now();
    const entry = this.reads.get(tokenHash);
    if (!entry || entry.resetAt <= now) {
      if (this.reads.size >= MAX_ENTRIES) this.prune(now);
      this.reads.set(tokenHash, { count: 1, resetAt: now + WINDOW_MS });
      return null;
    }
    if (entry.count >= MAX_READS) return Math.ceil((entry.resetAt - now) / 1000);
    entry.count += 1;
    return null;
  }

  /** Ended ones go first; if somebody tries thousands of addresses at once, all go. */
  private prune(now: number): void {
    for (const [key, entry] of this.reads) if (entry.resetAt <= now) this.reads.delete(key);
    if (this.reads.size >= MAX_ENTRIES) this.reads.clear();
  }
}

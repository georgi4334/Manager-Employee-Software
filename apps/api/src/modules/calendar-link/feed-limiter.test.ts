import { describe, expect, it } from 'vitest';
import { FeedLimiter, MAX_READS } from './feed-limiter.js';

describe('FeedLimiter', () => {
  it('answers a number of looks an hour, then says how long to wait', () => {
    let now = 0;
    const limiter = new FeedLimiter(() => now);
    for (let i = 0; i < MAX_READS; i++) expect(limiter.take('a')).toBeNull();
    now = 60_000;
    expect(limiter.take('a')).toBe(59 * 60);
    // Another address has its own count.
    expect(limiter.take('b')).toBeNull();
    now = 60 * 60_000;
    expect(limiter.take('a')).toBeNull();
  });

  it('forgets old addresses, and everything when somebody tries thousands', () => {
    let now = 0;
    const limiter = new FeedLimiter(() => now);
    const known = () => (limiter as unknown as { reads: Map<string, unknown> }).reads.size;
    for (let i = 0; i < 10_000; i++) limiter.take(`old-${i}`);
    now = 2 * 60 * 60_000;
    limiter.take('new');
    expect(known()).toBe(1);
    for (let i = 0; i < 10_000; i++) limiter.take(`guess-${i}`);
    expect(known()).toBeLessThan(10_000);
  });
});

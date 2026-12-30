import { afterEach, describe, expect, it, vi } from 'vitest';
import { mayReloadItself } from './reload';

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe('mayReloadItself', () => {
  const now = Date.UTC(2026, 11, 30, 12);

  it('allows the first reload, and the next one only after a minute', () => {
    expect(mayReloadItself(now)).toBe(true);
    sessionStorage.setItem('intime.reloadedAt', String(now));
    expect(mayReloadItself(now + 60_000)).toBe(false);
    expect(mayReloadItself(now + 60_001)).toBe(true);
  });

  it('refuses without a connection', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(mayReloadItself(now)).toBe(false);
  });

  it('refuses when the browser blocks storage, because nothing would stop a loop', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(mayReloadItself(now)).toBe(false);
  });
});

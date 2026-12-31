import { afterEach, describe, expect, it, vi } from 'vitest';
import { askToNotify, canNotify, earlier } from './reminder';

describe('earlier', () => {
  it('takes whole minutes off a time, also over the hour', () => {
    expect(earlier('17:30', 0)).toBe('17:30');
    expect(earlier('17:30', 10)).toBe('17:20');
    expect(earlier('17:05', 30)).toBe('16:35');
  });
  it('goes back over midnight instead of below zero', () => {
    expect(earlier('00:10', 15)).toBe('23:55');
    expect(earlier('00:00', 240)).toBe('20:00');
  });
});

describe('system notifications', () => {
  afterEach(() => vi.unstubAllGlobals());
  const browser = (permission: string, requestPermission = vi.fn()) => {
    vi.stubGlobal('Notification', { permission, requestPermission });
    return requestPermission;
  };

  it('are asked for once, and never again after an answer', async () => {
    const asked = browser('default');
    await askToNotify();
    expect(asked).toHaveBeenCalledTimes(1);
    for (const answer of ['granted', 'denied']) {
      const again = browser(answer);
      await askToNotify();
      expect(again).not.toHaveBeenCalled();
    }
  });
  it('may be missing or refuse to ask without breaking the reminder', async () => {
    vi.stubGlobal('Notification', undefined);
    expect(canNotify()).toBe(false);
    await expect(askToNotify()).resolves.toBeUndefined();
    browser('default', vi.fn().mockRejectedValue(new Error('no')));
    await expect(askToNotify()).resolves.toBeUndefined();
  });
});

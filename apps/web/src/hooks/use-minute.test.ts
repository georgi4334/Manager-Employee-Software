import { act, renderHook } from '@testing-library/react';
import { useMinute } from './use-minute';

const SINCE = '2026-10-20T06:00:00.000Z';
const at = (time: string) => new Date(`2026-10-20T${time}Z`);
const visible = (state: DocumentVisibilityState) =>
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);

describe('useMinute', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });
  const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));

  it('moves on exactly when another minute is full, not a minute after it was opened', () => {
    vi.setSystemTime(at('07:30:45'));
    const { result } = renderHook(() => useMinute(SINCE));
    expect(result.current).toEqual(at('07:30:45'));
    pass(14_999);
    expect(result.current).toEqual(at('07:30:45'));
    pass(1);
    expect(result.current).toEqual(at('07:31:00'));
    pass(60_000);
    expect(result.current).toEqual(at('07:32:00'));
  });

  it('stands still without anything to count from, and starts when there is', () => {
    vi.setSystemTime(at('07:30:00'));
    const { result, rerender } = renderHook(({ since }) => useMinute(since), {
      initialProps: { since: undefined as string | undefined },
    });
    pass(5 * 60_000);
    expect(result.current).toEqual(at('07:30:00'));
    expect(vi.getTimerCount()).toBe(0);
    rerender({ since: SINCE });
    pass(0);
    expect(result.current).toEqual(at('07:35:00')); // not the time the page was opened
    pass(60_000);
    expect(result.current).toEqual(at('07:36:00'));
    rerender({ since: undefined });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not move while the page is hidden, and catches up when it is shown again', () => {
    vi.setSystemTime(at('07:30:00'));
    const { result } = renderHook(() => useMinute(SINCE));
    visible('hidden');
    pass(30 * 60_000);
    expect(result.current).toEqual(at('07:30:00'));
    visible('visible');
    pass(10_000);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(result.current).toEqual(at('08:00:10'));
  });

  it('works with a start that is a little ahead of this clock', () => {
    vi.setSystemTime(at('05:59:50'));
    const { result } = renderHook(() => useMinute(SINCE));
    pass(10_000 + 60_000);
    expect(result.current).toEqual(at('06:01:00'));
  });

  it('leaves no timer behind', () => {
    vi.setSystemTime(at('07:30:00'));
    const { unmount } = renderHook(() => useMinute(SINCE));
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

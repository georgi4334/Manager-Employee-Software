import { act, renderHook } from '@testing-library/react';
import { useEffect } from 'react';
import { useTapGuard } from './use-tap-guard';

describe('useTapGuard', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  const start = (sending: boolean) =>
    renderHook((props) => useTapGuard(props.sending), { initialProps: { sending } });

  it('is off until something is sent', () => {
    const { result } = start(false);
    expect(result.current).toBe(false);
    pass(5000);
    expect(result.current).toBe(false);
  });

  it('stays on for a moment after the change was sent, without a gap', () => {
    const seen: boolean[] = [];
    const { rerender } = renderHook(
      ({ sending }) => {
        const busy = useTapGuard(sending);
        useEffect(() => void seen.push(busy));
      },
      { initialProps: { sending: false } },
    );
    rerender({ sending: true });
    pass(2000);
    const sent = seen.length;
    rerender({ sending: false });
    pass(599);
    // it was never off on the screen in between
    expect(seen.slice(sent)).not.toContain(false);
    pass(1);
    expect(seen.at(-1)).toBe(false);
  });

  it('counts the moment from the last change', () => {
    const { result, rerender } = start(true);
    rerender({ sending: false });
    pass(300);
    rerender({ sending: true });
    rerender({ sending: false });
    pass(300);
    expect(result.current).toBe(true);
    pass(300);
    expect(result.current).toBe(false);
  });
});

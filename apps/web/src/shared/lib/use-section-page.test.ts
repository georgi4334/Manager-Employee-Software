import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useSectionPage } from './use-section-page';

const setup = () => {
  const seen: number[] = [];
  const hook = renderHook(
    ({ section }) => {
      const [page, setPage] = useSectionPage(section);
      seen.push(page);
      return { page, setPage };
    },
    { initialProps: { section: 'received' } },
  );
  return { ...hook, seen };
};

describe('useSectionPage', () => {
  it('starts at page 1 and keeps the page within a section', () => {
    const { result, rerender } = setup();
    expect(result.current.page).toBe(1);
    act(() => result.current.setPage(3));
    rerender({ section: 'received' });
    expect(result.current.page).toBe(3);
  });

  it('starts another section at page 1 without ever naming the old page', () => {
    const { result, rerender, seen } = setup();
    act(() => result.current.setPage(2));
    seen.length = 0;
    rerender({ section: 'given' });
    expect(seen.every((page) => page === 1)).toBe(true);
    act(() => result.current.setPage(4));
    expect(result.current.page).toBe(4);
  });

  it('forgets the page of a section that was left', () => {
    const { result, rerender } = setup();
    act(() => result.current.setPage(2));
    rerender({ section: 'given' });
    rerender({ section: 'received' });
    expect(result.current.page).toBe(1);
  });
});

import { describe, expect, it } from 'vitest';
import { pieArcs, ringPath } from './pie-arcs';

describe('pieArcs', () => {
  it('covers the whole circle in order, skipping empty parts', () => {
    const arcs = pieArcs([30, 0, 10]);
    expect(arcs.map((a) => a.index)).toEqual([0, 2]);
    expect(arcs[0]!.start).toBe(0);
    expect(arcs[0]!.end).toBeCloseTo(270);
    expect(arcs[1]!.end).toBe(360);
    expect(arcs[0]!.path).toContain('A 50 50 0 1 1');
  });
  it('one part is the full circle; nothing is no slice', () => {
    expect(pieArcs([0, 5])).toEqual([expect.objectContaining({ index: 1, start: 0, end: 360 })]);
    expect(pieArcs([0, 0])).toEqual([]);
  });
});

describe('pieArcs with a hole (donut)', () => {
  it('draws ring segments: outer arc, a line in, the inner arc back', () => {
    const arcs = pieArcs([1, 1], 0.6);
    expect(arcs).toHaveLength(2);
    expect(arcs[0]!.path).toMatch(
      /^M 50\.000 0\.000 A 50 50 0 0 1 50\.000 100\.000 L 50\.000 80\.000 A 30 30 0 0 0 50\.000 20\.000 Z$/,
    );
    expect(arcs[0]!.path).not.toContain('M 50 50');
  });
  it('a single part is the full ring with its hole cut out', () => {
    const [arc] = pieArcs([0, 5], 0.6);
    expect(arc!.index).toBe(1);
    expect(arc!.path).toBe(ringPath(0.6));
    expect(ringPath(0.6)).toContain('M 50 20 A 30 30 0 1 0 50 80');
  });
  it('keeps the hole within 0 to 0.7 of the radius', () => {
    expect(ringPath(0)).toBe(ringPath(-1));
    expect(ringPath(5)).toBe(ringPath(0.7));
    expect(ringPath(Number.NaN)).toBe(ringPath(0));
  });
});

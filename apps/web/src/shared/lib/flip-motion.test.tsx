import { act, render } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Motion from '@/shared/lib/motion';
import { flipDelta, useFlipMotion } from './flip-motion';

vi.mock('@/shared/lib/motion', async (original) => ({
  ...(await original<typeof Motion>()),
  motionEnabled: () => motionOn,
}));
let motionOn = true;

describe('flipDelta', () => {
  const box = (left: number, top: number, width = 100, height = 50) => ({
    left,
    top,
    width,
    height,
  });
  it('is nothing for the same place, also with sub-pixel noise', () => {
    expect(flipDelta(box(0, 0), box(0.5, 0.4)).kind).toBe('none');
  });
  it('is a move with the offset back to the old place', () => {
    expect(flipDelta(box(200, 0), box(0, 60))).toEqual({
      kind: 'move',
      dx: 200,
      dy: -60,
      sx: 1,
      sy: 1,
    });
  });
  it('is a resize with the scale back to the old size', () => {
    const d = flipDelta(box(0, 0, 100, 50), box(0, 0, 400, 100));
    expect(d.kind).toBe('resize');
    expect(d.sx).toBe(0.25);
    expect(d.sy).toBe(0.5);
  });
  it('never divides by zero', () => {
    expect(flipDelta(box(0, 0), box(0, 0, 0, 0)).sx).toBe(1);
  });
});

/* A grid of 100px columns: each card is `span` columns wide, in order, 4 columns per row. */
function place(order: { id: string; span: number }[]) {
  const boxes = new Map<string, DOMRect>();
  let col = 0;
  let row = 0;
  for (const { id, span } of order) {
    if (col + span > 4) {
      col = 0;
      row += 1;
    }
    boxes.set(id, new DOMRect(col * 100, row * 60, span * 100, 50));
    col += span;
  }
  return boxes;
}

function Grid({
  onReady,
}: {
  onReady: (api: {
    change: (next: Item[], focus: string | null, removing?: string, skip?: string) => void;
    /** A layout change without a measurement first. */
    set?: (next: Item[]) => void;
  }) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<Item[]>(START);
  const capture = useFlipMotion(frame, items.map((i) => `${i.id}:${i.span}`).join());
  onReady({
    change: (next, focus, removing, skip) => {
      capture(focus, { removing, skip });
      setItems(next);
    },
    set: setItems,
  });
  return (
    <div ref={frame}>
      <ul>
        {items.map((i) => (
          <li key={i.id} data-flip={i.id} data-span={i.span}>
            {i.id}
          </li>
        ))}
      </ul>
    </div>
  );
}

interface Item {
  id: string;
  span: number;
}
const START: Item[] = [
  { id: 'a', span: 1 },
  { id: 'b', span: 1 },
  { id: 'c', span: 2 },
];

describe('useFlipMotion', () => {
  let calls: { el: Element; frames: Keyframe[] }[];
  let current: Item[];
  let cancelled: number;
  beforeEach(() => {
    motionOn = true;
    calls = [];
    cancelled = 0;
    current = START;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const id = this.getAttribute('data-flip');
      return (id && place(current).get(id)) || new DOMRect(0, 0, 400, 200);
    });
    HTMLElement.prototype.animate = vi.fn(function (this: Element, frames: Keyframe[]) {
      calls.push({ el: this, frames });
      return { finished: Promise.resolve(), cancel: () => cancelled++ } as unknown as Animation;
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
  });

  const setup = () => {
    let api!: {
      change: (next: Item[], focus: string | null, removing?: string, skip?: string) => void;
    };
    const view = render(<Grid onReady={(a) => (api = a)} />);
    const change = (next: Item[], focus: string | null, removing?: string, skip?: string) =>
      act(() => {
        api.change(next, focus, removing, skip);
        current = next;
      });
    return { view, change };
  };
  const on = (id: string) => calls.filter((c) => c.el.getAttribute('data-flip') === id);
  const overlays = () => calls.filter((c) => !c.el.hasAttribute('data-flip'));

  it('slides moved cards from their old place and rings the one that was moved', () => {
    const { change } = setup();
    change(
      [
        { id: 'b', span: 1 },
        { id: 'a', span: 1 },
        { id: 'c', span: 2 },
      ],
      'b',
    );
    expect(on('b')[0]!.frames[0]).toEqual({ transform: 'translate(100px, 0px)' });
    expect(on('a')[0]!.frames[0]).toEqual({ transform: 'translate(-100px, 0px)' });
    // c did not move
    expect(on('c')).toHaveLength(0);
    // one ring, nothing else on top
    expect(overlays()).toHaveLength(1);
  });

  it('leaves the empty place of a dragged card alone, and a second change takes over', () => {
    const { change } = setup();
    const swapped = [START[1]!, START[0]!, START[2]!];
    change(swapped, null, undefined, 'b');
    expect(on('b')).toHaveLength(0);
    expect(on('a')).toHaveLength(1);
    expect(cancelled).toBe(0);
    change(START, null, undefined, 'b');
    // the first slide stops, the new one starts from where the card is
    expect(cancelled).toBe(1);
    expect(on('a')).toHaveLength(2);
  });

  it('a wider card fades in while a tinted box grows from its old size', () => {
    const { change } = setup();
    change(
      [
        { id: 'a', span: 4 },
        { id: 'b', span: 1 },
        { id: 'c', span: 2 },
      ],
      'a',
    );
    expect(on('a')[0]!.frames).toEqual([{ opacity: 0.35 }, { opacity: 1 }]);
    const grow = overlays().find((c) => String(c.frames[0]!.transform).includes('scale'))!;
    expect(grow.frames[0]!.transform).toBe('translate(0px, 0px) scale(0.25, 1)');
    // b and c moved down a row
    expect(on('b')[0]!.frames[0]!.transform).toBe('translate(100px, -60px)');
  });

  it('a removed card fades out where it was and an added one fades in', () => {
    const { change } = setup();
    change(
      [
        { id: 'a', span: 1 },
        { id: 'c', span: 2 },
        { id: 'd', span: 1 },
      ],
      null,
      'b',
    );
    const ghost = overlays()[0]!;
    expect(ghost.frames[1]).toEqual({ opacity: 0, transform: 'scale(0.92)' });
    expect(ghost.el.textContent).toBe('b');
    expect(on('d')[0]!.frames[0]).toEqual({ opacity: 0, transform: 'scale(0.96)' });
    expect(on('c')[0]!.frames[0]!.transform).toBe('translate(100px, 0px)');
  });

  it('a measurement that no change used is dropped, so it never plays later', async () => {
    let api!: {
      change: (next: Item[], focus: string | null) => void;
      set?: (next: Item[]) => void;
    };
    render(<Grid onReady={(x) => (api = x)} />);
    // choosing the width a card already has: measured, nothing changes
    act(() => api.change(START, 'a'));
    await act(() => new Promise((resolve) => setTimeout(resolve, 40)));
    // a later change that skipped capture (e.g. leaving edit mode) must not replay the old one
    const next = [START[1]!, START[0]!, START[2]!];
    act(() => {
      current = next;
      api.set!(next);
    });
    expect(calls).toHaveLength(0);
  });

  it('does nothing with reduced motion', () => {
    motionOn = false;
    const { change } = setup();
    change(
      [
        { id: 'b', span: 1 },
        { id: 'a', span: 1 },
      ],
      'b',
    );
    expect(calls).toHaveLength(0);
  });
});

import { placeWidgets, type DashboardSpan } from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { dashboardTarget, type DashboardTarget } from './drop-target';

/** Columns of 100px, rows of 100px with 20px between them. */
const boxesOf = (widgets: string[], spans: DashboardSpan[], columns: number) =>
  placeWidgets(spans, columns).map((p, i) => ({
    id: widgets[i]!,
    left: p.col * 100,
    top: p.row * 120,
    width: p.width * 100,
    height: 100,
  }));

// [a a b b] [c d d d]
const origin = {
  widgets: ['a', 'b', 'c', 'd'],
  spans: [2, 2, 1, 3] as DashboardSpan[],
};
const at = (
  x: number,
  y: number,
  over: Partial<Parameters<typeof dashboardTarget>[0]> = {},
): DashboardTarget | null =>
  dashboardTarget({
    point: { x, y },
    boxes: boxesOf(origin.widgets, origin.spans, 4),
    dragged: 'c',
    origin,
    current: null,
    columns: 4,
    ...over,
  });

describe('dashboardTarget', () => {
  it('is beside a card, on the half the pointer is over', () => {
    expect(at(210, 50)).toEqual({ kind: 'beside', index: 1, side: 'before' });
    expect(at(390, 50)).toEqual({ kind: 'beside', index: 1, side: 'after' });
  });
  it('is a row of its own between rows, above the first and below the last', () => {
    expect(at(210, 110, { dragged: 'a' })).toEqual({ kind: 'row', row: 1 });
    expect(at(210, -5)).toEqual({ kind: 'row', row: 0 });
    expect(at(210, 225)).toEqual({ kind: 'row', row: 2 });
  });
  it('keeps the place over the empty place and far outside', () => {
    expect(at(50, 170)).toBeNull();
    expect(at(210, -100)).toBeNull();
    expect(at(210, 400)).toBeNull();
    expect(at(700, 50)).toBeNull();
    expect(at(0, 0, { boxes: [] })).toBeNull();
  });
  it('keeps a widget alone in its row when the pointer is just above or below it', () => {
    const widgets = ['a', 'b', 'c'];
    const spans: DashboardSpan[] = [4, 2, 4];
    const alone = {
      boxes: boxesOf(widgets, spans, 4),
      origin: { widgets, spans },
      dragged: 'b',
    };
    expect(at(50, 110, alone)).toBeNull();
    expect(at(50, 230, alone)).toBeNull();
  });
  it('answers in rows of the start, whatever the preview shows', () => {
    // c already sits in the first row: [a a c b] [d d d d]
    const boxes = boxesOf(['a', 'c', 'b', 'd'], [2, 1, 1, 4], 4);
    expect(at(10, 170, { boxes })).toEqual({ kind: 'beside', index: 3, side: 'before' });
    expect(at(10, 110, { boxes })).toEqual({ kind: 'row', row: 1 });
  });
  it('goes home over the widget it traded places with', () => {
    // [a b c d] [e e f f], f held over b: [a f c d] [e e b b]
    const widgets = ['a', 'b', 'c', 'd', 'e', 'f'];
    const spans: DashboardSpan[] = [1, 1, 1, 1, 2, 2];
    const traded = {
      origin: { widgets, spans },
      boxes: boxesOf(['a', 'f', 'c', 'd', 'e', 'b'], spans, 4),
      dragged: 'f',
      current: { kind: 'beside', index: 1, side: 'before' } as const,
    };
    expect(at(350, 170, traded)).toEqual({ kind: 'home' });
    expect(at(250, 50, traded)).toEqual({ kind: 'beside', index: 2, side: 'after' });
  });
  it('on a narrow grid the gap between two rows is right before the card below it', () => {
    // two columns, [a b] [c d] [e f]; a is held after d: [b c] [d a] [e f]
    const widgets = ['a', 'b', 'c', 'd', 'e', 'f'];
    const spans: DashboardSpan[] = [1, 1, 1, 1, 1, 1];
    const held = {
      origin: { widgets, spans },
      boxes: boxesOf(['b', 'c', 'd', 'a', 'e', 'f'], spans, 2),
      dragged: 'a',
      current: { kind: 'beside', index: 3, side: 'after' } as const,
      columns: 2,
    };
    expect(at(50, 110, held)).toEqual({ kind: 'beside', index: 3, side: 'before' });
    expect(at(50, 350, held)).toEqual({ kind: 'row', row: 3 });
  });
  it('on one column a card has only above and below', () => {
    const phone = { columns: 1, boxes: boxesOf(origin.widgets, origin.spans, 1) };
    expect(at(90, 20, phone)).toEqual({ kind: 'beside', index: 0, side: 'before' });
    expect(at(10, 80, phone)).toEqual({ kind: 'beside', index: 0, side: 'after' });
  });
  it('the add tile stands for the end', () => {
    const tile = { left: 0, top: 240, width: 100, height: 100 };
    expect(at(50, 290, { tile })).toEqual({ kind: 'row', row: 2 });
    const widgets = ['a', 'b'];
    const spans: DashboardSpan[] = [2, 1];
    const beside = {
      origin: { widgets, spans },
      boxes: boxesOf(widgets, spans, 4),
      tile: { left: 300, top: 0, width: 100, height: 100 },
    };
    expect(at(350, 50, { ...beside, dragged: 'a' })).toEqual({
      kind: 'beside',
      index: 1,
      side: 'after',
    });
    expect(at(350, 50, { ...beside, dragged: 'b' })).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import {
  DASHBOARD_WIDGETS,
  DEFAULT_DASHBOARD,
  MAX_DASHBOARD_WIDGETS,
  WIDGET_DEFAULT_SPAN,
  dashboardLayoutRequestSchema,
  gridMoveTarget,
  moveInGrid,
  moveWidget,
  normalizeDashboard,
  normalizeLayout,
  placeWidgets,
  type DashboardSpan,
} from './dashboard.js';

describe('dashboard layout request', () => {
  it('accepts known widgets in any order, and an empty dashboard', () => {
    expect(
      dashboardLayoutRequestSchema.safeParse({ widgets: ['tasks', 'stat_hours'] }).success,
    ).toBe(true);
    expect(dashboardLayoutRequestSchema.safeParse({ widgets: [] }).success).toBe(true);
    expect(
      dashboardLayoutRequestSchema.safeParse({ widgets: [...DASHBOARD_WIDGETS] }).success,
    ).toBe(true);
  });
  it.each([
    ['an unknown widget', { widgets: ['tasks', 'payroll'] }],
    ['a widget twice', { widgets: ['tasks', 'tasks'] }],
    ['no list', {}],
    ['a list that is not strings', { widgets: [1] }],
  ])('refuses %s', (_name, body) => {
    expect(dashboardLayoutRequestSchema.safeParse(body).success).toBe(false);
  });
  it('the catalog fits the limit and the default uses known widgets only', () => {
    expect(DASHBOARD_WIDGETS.length).toBeLessThanOrEqual(MAX_DASHBOARD_WIDGETS);
    expect(normalizeLayout(DEFAULT_DASHBOARD)).toEqual(DEFAULT_DASHBOARD);
  });
});

describe('normalizeLayout', () => {
  it('drops unknown and repeated ids and keeps the order', () => {
    expect(normalizeLayout(['tasks', 'gone', 'time', 'tasks'])).toEqual(['tasks', 'time']);
  });
});

describe('moveWidget', () => {
  const list = ['a', 'b', 'c'];
  it('moves up and down', () => {
    expect(moveWidget(list, 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveWidget(list, 1, 1)).toEqual(['a', 'c', 'b']);
  });
  it('changes nothing at the edges or out of range', () => {
    expect(moveWidget(list, 0, -1)).toEqual(list);
    expect(moveWidget(list, 2, 1)).toEqual(list);
    expect(moveWidget(list, 5, -1)).toEqual(list);
  });
  it('does not change the original list', () => {
    moveWidget(list, 0, 1);
    expect(list).toEqual(['a', 'b', 'c']);
  });
});

describe('dashboard spans', () => {
  it('accepts one span per widget, or none', () => {
    const ok = (body: unknown) => dashboardLayoutRequestSchema.safeParse(body).success;
    expect(ok({ widgets: ['tasks', 'time'], spans: [3, 1] })).toBe(true);
    expect(ok({ widgets: ['tasks'] })).toBe(true);
    expect(ok({ widgets: [], spans: [] })).toBe(true);
  });
  it.each([
    ['fewer spans than widgets', { widgets: ['tasks', 'time'], spans: [1] }],
    ['more spans than widgets', { widgets: ['tasks'], spans: [1, 2] }],
    ['a span of 0', { widgets: ['tasks'], spans: [0] }],
    ['a span of 5', { widgets: ['tasks'], spans: [5] }],
    ['a fractional span', { widgets: ['tasks'], spans: [1.5] }],
    ['a span as text', { widgets: ['tasks'], spans: ['2'] }],
  ])('refuses %s', (_name, body) => {
    expect(dashboardLayoutRequestSchema.safeParse(body).success).toBe(false);
  });
  it('names the mismatch', () => {
    const result = dashboardLayoutRequestSchema.safeParse({ widgets: ['tasks'], spans: [] });
    expect(result.error?.issues[0]).toMatchObject({ path: ['spans'], message: 'spans_mismatch' });
  });
  it('accepts every quarter, the full row included', () => {
    expect(
      dashboardLayoutRequestSchema.safeParse({
        widgets: ['tasks', 'time', 'roles', 'goals'],
        spans: [1, 2, 3, 4],
      }).success,
    ).toBe(true);
  });
  it('every widget has a default span of 1 to 4', () => {
    for (const id of DASHBOARD_WIDGETS) expect([1, 2, 3, 4]).toContain(WIDGET_DEFAULT_SPAN[id]);
  });
  it('the default layout fills its rows at 4 columns (no gap before the last row)', () => {
    const places = placeWidgets(
      DEFAULT_DASHBOARD.map((id) => WIDGET_DEFAULT_SPAN[id]),
      4,
    );
    const last = Math.max(...places.map((p) => p.row));
    for (let row = 0; row < last; row++) {
      const used = places.filter((p) => p.row === row).reduce((sum, p) => sum + p.width, 0);
      expect(used, `row ${row}`).toBe(4);
    }
  });
});

describe('normalizeDashboard', () => {
  it('keeps ids with their spans', () => {
    expect(normalizeDashboard(['tasks', 'time'], [3, 1])).toEqual({
      widgets: ['tasks', 'time'],
      spans: [3, 1],
    });
  });
  it('gives missing and invalid spans the default (older layouts have none)', () => {
    expect(normalizeDashboard(['tasks', 'time', 'goals'], [2, 9])).toEqual({
      widgets: ['tasks', 'time', 'goals'],
      spans: [2, WIDGET_DEFAULT_SPAN.time, WIDGET_DEFAULT_SPAN.goals],
    });
    expect(normalizeDashboard(['time']).spans).toEqual([2]);
  });
  it('drops unknown and repeated ids together with their spans', () => {
    expect(normalizeDashboard(['gone', 'tasks', 'tasks', 'time'], [3, 2, 1, 3])).toEqual({
      widgets: ['tasks', 'time'],
      spans: [2, 3],
    });
  });
});

describe('placeWidgets', () => {
  it('flows left to right and wraps what does not fit', () => {
    expect(placeWidgets([1, 1, 2, 3, 1], 3)).toEqual([
      { row: 0, col: 0, width: 1 },
      { row: 0, col: 1, width: 1 },
      { row: 1, col: 0, width: 2 },
      { row: 2, col: 0, width: 3 },
      { row: 3, col: 0, width: 1 },
    ]);
  });
  it('narrows spans to the column count', () => {
    expect(placeWidgets([3, 1, 1], 2)).toEqual([
      { row: 0, col: 0, width: 2 },
      { row: 1, col: 0, width: 1 },
      { row: 1, col: 1, width: 1 },
    ]);
    expect(placeWidgets([2, 3], 1).map((p) => p.row)).toEqual([0, 1]);
  });
  it('handles an empty layout', () => {
    expect(placeWidgets([], 3)).toEqual([]);
  });
});

describe('moving in the grid', () => {
  // rows at 3 columns: [a b c] [d e f] [g]
  const list = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  const ones: DashboardSpan[] = [1, 1, 1, 1, 1, 1, 1];
  const move = (index: number, dir: 'left' | 'right' | 'up' | 'down', spans = ones, cols = 3) =>
    moveInGrid(list, spans, index, dir, cols).list.join('');

  it('moves left and right inside a row', () => {
    expect(move(1, 'left')).toBe('bacdefg');
    expect(move(1, 'right')).toBe('acbdefg');
  });
  it('does not move left or right across a row edge', () => {
    expect(gridMoveTarget(ones, 0, 'left', 3)).toBeNull();
    expect(gridMoveTarget(ones, 2, 'right', 3)).toBeNull();
    expect(gridMoveTarget(ones, 3, 'left', 3)).toBeNull();
    expect(gridMoveTarget(ones, 6, 'right', 3)).toBeNull();
  });
  it('moves up into the same column of the row above', () => {
    // e (row 1, column 1) takes b's place
    expect(move(4, 'up')).toBe('aebcdfg');
  });
  it('moves down into the same column of the row below', () => {
    // b (row 0, column 1) lands after e: [a c d] [e b f] [g]
    expect(move(1, 'down')).toBe('acdebfg');
  });
  it('uses the last widget of a shorter row', () => {
    // c (column 2) moving down to the last row, which only has g in column 0
    expect(move(5, 'down')).toBe('abcdegf');
  });
  it('does not move up from the first row or down from the last', () => {
    expect(gridMoveTarget(ones, 1, 'up', 3)).toBeNull();
    expect(gridMoveTarget(ones, 6, 'down', 3)).toBeNull();
  });
  it('finds the widget covering the column when widths differ', () => {
    // [a(2) b] [c d e]: d (column 1) moving up lands on a, which covers columns 0-1
    const spans: DashboardSpan[] = [2, 1, 1, 1, 1];
    expect(moveInGrid(['a', 'b', 'c', 'd', 'e'], spans, 3, 'up', 3)).toEqual({
      list: ['d', 'a', 'b', 'c', 'e'],
      spans: [1, 2, 1, 1, 1],
    });
  });
  it('a full-width widget cannot move left or right', () => {
    const spans: DashboardSpan[] = [3, 1, 1];
    expect(gridMoveTarget(spans, 0, 'right', 3)).toBeNull();
    expect(gridMoveTarget(spans, 1, 'left', 3)).toBeNull();
  });
  it('on one column up and down are previous and next, left and right never', () => {
    expect(move(2, 'up', ones, 1)).toBe('acbdefg');
    expect(move(2, 'down', ones, 1)).toBe('abdcefg');
    expect(gridMoveTarget(ones, 2, 'left', 1)).toBeNull();
    expect(gridMoveTarget(ones, 2, 'right', 1)).toBeNull();
  });
  it('moves the span with the widget and leaves the input alone', () => {
    const spans: DashboardSpan[] = [1, 2, 1, 1, 1, 1, 1];
    const result = moveInGrid(list, spans, 1, 'left', 3);
    expect(result).toEqual({ list: ['b', 'a', ...list.slice(2)], spans: [2, 1, 1, 1, 1, 1, 1] });
    expect(spans[1]).toBe(2);
    expect(list[0]).toBe('a');
  });
  it('changes nothing for an index out of range', () => {
    expect(move(9, 'up')).toBe(list.join(''));
    expect(gridMoveTarget(ones, -1, 'down', 3)).toBeNull();
  });
  it('works on the 4-column desktop grid with quarter widths', () => {
    // [a b c(2)] [d(3) e] [f(4)] [g]
    const spans: DashboardSpan[] = [1, 1, 2, 3, 1, 4, 1];
    expect(placeWidgets(spans, 4).map((p) => p.row)).toEqual([0, 0, 0, 1, 1, 2, 3]);
    // e sits in column 3, under c (columns 2-3): up takes c's place
    expect(move(4, 'up', spans, 4)).toBe('abecdfg');
    // a full-width widget never moves sideways, but up and down
    expect(gridMoveTarget(spans, 5, 'left', 4)).toBeNull();
    expect(gridMoveTarget(spans, 5, 'right', 4)).toBeNull();
    expect(move(5, 'down', spans, 4)).toBe('abcdegf');
    // on 3 columns a full-width (4) widget still fills its row
    expect(placeWidgets([1, 4, 1], 3)).toEqual([
      { row: 0, col: 0, width: 1 },
      { row: 1, col: 0, width: 3 },
      { row: 2, col: 0, width: 1 },
    ]);
  });
});

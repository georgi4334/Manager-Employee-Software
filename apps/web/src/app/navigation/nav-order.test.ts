import { describe, expect, it } from 'vitest';
import { NAV_ITEMS } from './nav';
import {
  groupNavItems,
  isDefaultGroupOrder,
  MOVABLE_NAV_GROUPS,
  moveNavGroup,
  navGroupOrder,
  normalizeGroupOrder,
} from './nav-order';

const DEFAULT = [...MOVABLE_NAV_GROUPS];

describe('normalizeGroupOrder', () => {
  it('keeps a complete valid order', () => {
    const order = ['insights', 'growth', 'people', 'work', 'workday'];
    expect(normalizeGroupOrder(order)).toEqual(order);
  });

  it.each([null, undefined, 'work', 42, { work: 1 }])(
    'falls back to the default for %j',
    (stored) => {
      expect(normalizeGroupOrder(stored)).toEqual(DEFAULT);
    },
  );

  it('drops unknown and repeated ids and never moves top or admin', () => {
    expect(normalizeGroupOrder(['admin', 'growth', 'top', 'growth', 'nope', 7])).toEqual([
      'growth',
      'workday',
      'work',
      'people',
      'insights',
    ]);
  });

  it('appends groups missing from an older stored value in the default order', () => {
    expect(normalizeGroupOrder(['people', 'work'])).toEqual([
      'people',
      'work',
      'workday',
      'growth',
      'insights',
    ]);
  });
});

describe('moveNavGroup', () => {
  it('moves a group up and down by one', () => {
    expect(moveNavGroup(DEFAULT, 'people', 'up')).toEqual([
      'workday',
      'people',
      'work',
      'growth',
      'insights',
    ]);
    expect(moveNavGroup(DEFAULT, 'people', 'down')).toEqual([
      'workday',
      'work',
      'growth',
      'people',
      'insights',
    ]);
  });

  it('changes nothing past either end', () => {
    expect(moveNavGroup(DEFAULT, 'workday', 'up')).toEqual(DEFAULT);
    expect(moveNavGroup(DEFAULT, 'insights', 'down')).toEqual(DEFAULT);
  });

  it('skips groups the person cannot see, which keep their places', () => {
    const visible = ['workday', 'people', 'growth'] as const;
    expect(moveNavGroup(DEFAULT, 'people', 'up', visible)).toEqual([
      'people',
      'work',
      'workday',
      'growth',
      'insights',
    ]);
    // growth is the last visible group, so down changes nothing although insights follows
    expect(moveNavGroup(DEFAULT, 'growth', 'down', visible)).toEqual(DEFAULT);
  });

  it('ignores a group that is not visible', () => {
    expect(moveNavGroup(DEFAULT, 'work', 'up', ['workday', 'people'])).toEqual(DEFAULT);
  });

  it('does not change the order it was given', () => {
    const order = [...DEFAULT];
    moveNavGroup(order, 'work', 'down');
    expect(order).toEqual(DEFAULT);
  });
});

describe('menu order', () => {
  it('knows the default order', () => {
    expect(isDefaultGroupOrder(DEFAULT)).toBe(true);
    expect(isDefaultGroupOrder(moveNavGroup(DEFAULT, 'work', 'down'))).toBe(false);
  });

  it('keeps top first and admin last whatever the arranged order', () => {
    const order = ['insights', 'growth', 'people', 'work', 'workday'] as const;
    expect(navGroupOrder(order)).toEqual(['top', ...order, 'admin']);
    expect(groupNavItems(NAV_ITEMS, order).map((g) => g.group)).toEqual(['top', ...order, 'admin']);
  });
});

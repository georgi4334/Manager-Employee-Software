import { describe, expect, it } from 'vitest';
import { paths } from './paths';

describe('paths', () => {
  it('makes the address of a page, with and without a query', () => {
    expect(paths.goals.list.getHref()).toBe('/goals');
    expect(paths.leave.getHref({ tab: 'approvals' })).toBe('/leave?tab=approvals');
  });

  it('puts the id where the pattern has it', () => {
    expect(paths.employees.detail.getHref('e1')).toBe('/employees/e1');
    expect(paths.employees.edit.getHref('e1')).toBe('/employees/e1/edit');
    expect(paths.goals.detail.getHref('g1', { from: 'list' })).toBe('/goals/g1?from=list');
  });

  it('escapes ids and values, so neither can lead to another page', () => {
    expect(paths.goals.detail.getHref('../roles?x=1')).toBe('/goals/..%2Froles%3Fx%3D1');
    expect(paths.tasks.getHref({ project: 'p1', q: 'A&B=C #1' })).toBe(
      '/tasks?project=p1&q=A%26B%3DC+%231',
    );
  });
});

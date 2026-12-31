import type { EmployeeList, ProjectList, TaskList } from '@intime/contracts';
import { Clock } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import type { PaletteEntry } from './entries';
import { groupOptions, paletteOptions } from './palette-options';

const entry = (kind: PaletteEntry['kind'], label: string): PaletteEntry => ({
  kind,
  id: `${kind}:${label}`,
  to: '/x',
  icon: Clock,
  label,
});
const entries = [
  entry('page', 'Leave'),
  entry('section', 'Leave › Team'),
  entry('action', 'Request leave'),
  entry('action', 'Log time'),
];
const people = [
  { id: 'p1', firstName: 'Lena', lastName: 'Leaf', jobTitle: 'Designer', department: null },
] as unknown as EmployeeList['items'];
const projects = [
  { id: 'r1', code: 'LEA', name: 'Leave portal', client: { id: 'c1', name: 'Acme' } },
] as unknown as ProjectList['items'];
const tasks = [
  { id: 't1', key: 'LEA-1', title: 'Leave form', project: { id: 'r1', name: 'Leave portal' } },
] as unknown as TaskList['items'];

const options = (given: Partial<Parameters<typeof paletteOptions>[0]> = {}) =>
  paletteOptions({
    text: 'lea',
    q: 'lea',
    scope: 'all',
    entries,
    people,
    projects,
    tasks,
    ...given,
  });
const groups = (list: ReturnType<typeof options>) => [...new Set(list.map((o) => o.group))];

describe('paletteOptions', () => {
  it('puts places before actions once something is typed, and then what was found', () => {
    expect(groups(options())).toEqual(['pages', 'actions', 'people', 'projects', 'tasks']);
  });

  it('starts with the actions while nothing is typed, without old results', () => {
    expect(groups(options({ text: '  ', q: '' }))).toEqual(['actions', 'pages']);
    expect(groups(options({ text: '', q: 'lea' }))).toEqual(['actions', 'pages']);
  });

  it('shows only the kind of the chosen scope', () => {
    expect(groups(options({ scope: 'pages' }))).toEqual(['pages', 'actions']);
    expect(groups(options({ scope: 'people' }))).toEqual(['people']);
    expect(groups(options({ scope: 'tasks' }))).toEqual(['tasks']);
    expect(options({ scope: 'projects', projects: [] })).toEqual([]);
  });

  it('says what a result is and leads to it', () => {
    const found = options();
    expect(found.find((o) => o.group === 'people')).toMatchObject({
      label: 'Lena Leaf',
      detail: 'Designer',
      to: '/employees/p1',
    });
    expect(found.find((o) => o.group === 'projects')).toMatchObject({ detail: 'LEA · Acme' });
    expect(found.find((o) => o.group === 'tasks')).toMatchObject({
      detail: 'LEA-1 · Leave portal',
      to: '/tasks?project=r1&q=LEA-1',
    });
  });

  it('shows at most eight pages, and four actions before typing', () => {
    const many = Array.from({ length: 12 }, (_, i) => [
      entry('page', `Leave ${i}`),
      entry('action', `Leave action ${i}`),
    ]).flat();
    const count = (text: string, group: string) =>
      options({ text, q: '', entries: many }).filter((o) => o.group === group).length;
    expect([count('lea', 'pages'), count('lea', 'actions')]).toEqual([8, 8]);
    expect([count('', 'pages'), count('', 'actions')]).toEqual([8, 4]);
  });
});

describe('groupOptions', () => {
  it('keeps the position of every option in the whole list', () => {
    const list = options();
    const grouped = groupOptions(list);
    expect(grouped.map((g) => g.group)).toEqual([
      'pages',
      'actions',
      'people',
      'projects',
      'tasks',
    ]);
    expect(grouped.flatMap((g) => g.items.map((i) => i.index))).toEqual(list.map((_, i) => i));
  });

  it('has no heading for a group without options', () => {
    expect(groupOptions([])).toEqual([]);
    expect(groupOptions(options({ scope: 'people' })).map((g) => g.group)).toEqual(['people']);
  });
});

import type { SkillCatalog, SkillRating } from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { cardSkills, suggestions } from './people-search';

const skill = (name: string) => ({
  id: name,
  name,
  description: null,
  archived: false,
  canDelete: false,
});
const category = (name: string, ...skills: string[]) => ({
  id: `c-${name}`,
  name,
  canDelete: false,
  skills: skills.map(skill),
});
const catalog: Pick<SkillCatalog, 'categories'> = {
  categories: [
    category('Frameworks', 'NestJS', 'React'),
    category('Practices', 'Code review', 'Accessibility', 'Éclair'),
    category('Reading', 'German'),
    category('Rest'),
  ],
};
const person = (firstName: string, lastName: string) => ({ id: firstName, firstName, lastName });
const PEOPLE = [person('Andrea', 'Novak'), person('Dan', 'Dev'), person('Hana', 'Horák')];
const found = (text: string, people = PEOPLE) =>
  suggestions(catalog, people, text).map((s) => `${s.kind} ${s.name}`);

describe('suggestions', () => {
  it('offers skills, then categories, then people, names that start with the text first', () => {
    expect(found('re')).toEqual([
      'skill React',
      'skill Code review',
      'category Reading',
      'person Andrea Novak',
    ]);
  });

  it('says to which category a skill belongs', () => {
    expect(suggestions(catalog, [], 'react')).toEqual([
      { kind: 'skill', id: 'React', name: 'React', detail: 'Frameworks' },
    ]);
  });

  it('ignores case and accents and takes several words', () => {
    expect(found('ECLAIR')).toEqual(['skill Éclair']);
    expect(found('horak')).toEqual(['person Hana Horák']);
    expect(found('rev code')).toEqual(['skill Code review']);
  });

  it('offers nothing for no text, no match or an empty category', () => {
    expect(found('   ')).toEqual([]);
    expect(found('cobol')).toEqual([]);
    expect(found('rest')).toEqual([]);
  });

  it('keeps the list short: five skills, two categories, three people', () => {
    const many = {
      categories: Array.from({ length: 4 }, (_, n) => category(`Area ${n}`, `A${n}x`, `A${n}y`)),
    };
    const crowd = Array.from({ length: 9 }, (_, n) => person(`Ann${n}`, 'Test'));
    const kinds = suggestions(many, crowd, 'a').map((s) => s.kind);
    expect(kinds.filter((k) => k === 'skill')).toHaveLength(5);
    expect(kinds.filter((k) => k === 'category')).toHaveLength(2);
    expect(kinds.filter((k) => k === 'person')).toHaveLength(3);
  });
});

describe('cardSkills', () => {
  const rating = (skillId: string, level: number): SkillRating => ({
    skillId,
    level,
    assessedBy: null,
    selfAssessed: true,
    assessedAt: '2026-10-20T10:00:00Z',
  });
  const ratings = [
    rating('NestJS', 2),
    rating('React', 4),
    rating('Code review', 5),
    rating('Accessibility', 4),
    rating('German', 1),
  ];
  const top = (filter: Parameters<typeof cardSkills>[2]) =>
    cardSkills(catalog, ratings, filter).top.map((s) => `${s.name} ${s.level}`);

  it('counts all skills and names the three best, equal levels by name', () => {
    expect(cardSkills(catalog, ratings, null).count).toBe(5);
    expect(top(null)).toEqual(['Code review 5', 'Accessibility 4', 'React 4']);
  });

  it('names the best of a category, or only the skill that was looked for', () => {
    expect(top({ kind: 'category', id: 'c-Frameworks', name: 'Frameworks' })).toEqual([
      'React 4',
      'NestJS 2',
    ]);
    expect(top({ kind: 'skill', id: 'German', name: 'German' })).toEqual(['German 1']);
    expect(cardSkills(catalog, ratings, { kind: 'skill', id: 'German', name: '' }).count).toBe(5);
  });

  it('is empty for somebody without skills', () => {
    expect(cardSkills(catalog, [], null)).toEqual({ count: 0, top: [] });
  });
});

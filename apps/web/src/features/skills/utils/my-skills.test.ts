import type { SkillCatalog, SkillRating } from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { searchGroups, skillGroups, skillSummary, splitSkills } from './my-skills';

const skill = (id: string, o: { archived?: boolean; description?: string } = {}) => ({
  id,
  name: id,
  description: o.description ?? null,
  archived: o.archived ?? false,
  canDelete: false,
});
const catalog: Pick<SkillCatalog, 'categories'> = {
  categories: [
    {
      id: 'c1',
      name: 'Languages',
      canDelete: false,
      skills: [
        skill('TypeScript', { description: 'Typed JavaScript' }),
        skill('SQL'),
        skill('Éclair'),
      ],
    },
    { id: 'c2', name: 'Old', canDelete: false, skills: [skill('Flash', { archived: true })] },
    { id: 'c3', name: 'Empty', canDelete: true, skills: [] },
  ],
};
const DAN = { id: 'dan', firstName: 'Dan', lastName: 'Dev' };
const rating = (skillId: string, level: number, o: Partial<SkillRating> = {}): SkillRating => ({
  skillId,
  level,
  assessedBy: DAN,
  selfAssessed: true,
  assessedAt: '2026-10-20T10:00:00Z',
  ...o,
});
const levels = (groups: ReturnType<typeof skillGroups>) =>
  Object.fromEntries(groups.flatMap((g) => g.skills.map((s) => [s.name, s.level])));
const names = (groups: ReturnType<typeof skillGroups>) =>
  groups.flatMap((g) => g.skills.map((s) => s.name));

describe('skillGroups', () => {
  it('puts the levels into the catalog and counts them per category', () => {
    const groups = skillGroups(catalog, [rating('SQL', 3)]);
    expect(groups.map((g) => [g.name, g.count])).toEqual([['Languages', 1]]);
    expect(levels(groups)).toEqual({ TypeScript: null, SQL: 3, Éclair: null });
  });

  it('shows an archived skill only with a level, and no empty category', () => {
    expect(names(skillGroups(catalog, []))).not.toContain('Flash');
    expect(names(skillGroups(catalog, [rating('Flash', 5)]))).toContain('Flash');
    expect(skillGroups(catalog, []).map((g) => g.name)).toEqual(['Languages']);
  });

  it('leaves out what somebody does not have when nothing can be added', () => {
    expect(names(skillGroups(catalog, [rating('SQL', 3)], { canAdd: false }))).toEqual(['SQL']);
    expect(skillGroups(catalog, [], { canAdd: false })).toEqual([]);
  });

  it('names who rated only when it was somebody else', () => {
    const [group] = skillGroups(catalog, [
      rating('SQL', 3, { selfAssessed: false }),
      rating('TypeScript', 4),
      rating('Éclair', 1, { selfAssessed: false, assessedBy: null }),
    ]);
    const by = Object.fromEntries(group!.skills.map((s) => [s.name, s.ratedBy]));
    expect(by).toEqual({
      SQL: { name: 'Dan Dev', at: '2026-10-20T10:00:00Z' },
      TypeScript: null,
      Éclair: null,
    });
  });

  it('counts a change on its way, the last one of a skill, without saying who rated', () => {
    const groups = skillGroups(
      catalog,
      [rating('SQL', 3, { selfAssessed: false }), rating('TypeScript', 2)],
      {
        changes: [
          { skillId: 'SQL', level: 4 },
          { skillId: 'SQL', level: 5 },
          { skillId: 'TypeScript', level: null },
          { skillId: 'Éclair', level: 1 },
        ],
      },
    );
    expect(levels(groups)).toEqual({ TypeScript: null, SQL: 5, Éclair: 1 });
    expect(groups[0]!.count).toBe(2);
    expect(groups[0]!.skills.every((s) => s.ratedBy === null)).toBe(true);
  });

  it('drops an archived skill as soon as its level is being removed', () => {
    const groups = skillGroups(catalog, [rating('Flash', 5)], {
      changes: [{ skillId: 'Flash', level: null }],
    });
    expect(names(groups)).not.toContain('Flash');
  });
});

describe('splitSkills', () => {
  const [group] = skillGroups(catalog, [rating('SQL', 3)]);
  const split = (added: string[]) => {
    const { own, others } = splitSkills(group!.skills, added);
    return [own.map((s) => s.name), others.map((s) => s.name)];
  };

  it('puts what the person has apart from what can be added', () => {
    expect(split([])).toEqual([['SQL'], ['TypeScript', 'Éclair']]);
  });

  it('adds new ones at the end in the order of the taps, with or without a level', () => {
    expect(split(['Éclair', 'TypeScript'])).toEqual([['SQL', 'Éclair', 'TypeScript'], []]);
    expect(split(['SQL', 'TypeScript'])).toEqual([['SQL', 'TypeScript'], ['Éclair']]);
  });

  it('ignores an added skill that is gone', () => {
    expect(split(['nothing'])).toEqual([['SQL'], ['TypeScript', 'Éclair']]);
  });
});

describe('searchGroups', () => {
  const groups = skillGroups(catalog, [rating('SQL', 3), rating('Flash', 2)]);

  it('leaves everything without a word', () => {
    expect(names(searchGroups(groups, '  '))).toEqual(['TypeScript', 'SQL', 'Éclair', 'Flash']);
  });

  it('searches name, description and category, without case or accents', () => {
    expect(names(searchGroups(groups, 'ECLAIR'))).toEqual(['Éclair']);
    expect(names(searchGroups(groups, 'javascript'))).toEqual(['TypeScript']);
    expect(names(searchGroups(groups, 'lang sq'))).toEqual(['SQL']);
    expect(searchGroups(groups, 'cobol')).toEqual([]);
  });

  it('keeps the count of the whole category', () => {
    expect(searchGroups(groups, 'type').map((g) => g.count)).toEqual([1]);
  });
});

describe('skillSummary', () => {
  it('counts the skills a person has', () => {
    const groups = skillGroups(catalog, [rating('SQL', 1), rating('Flash', 2)]);
    expect(skillSummary(groups).count).toBe(2);
    expect(skillSummary([])).toEqual({ count: 0, strongest: [] });
  });

  it('names at most five strengths from Proficient up, best first', () => {
    const wide = {
      categories: [
        { id: 'c', name: 'C', canDelete: false, skills: 'GFEDCBA'.split('').map((n) => skill(n)) },
      ],
    };
    const { strongest } = skillSummary(
      skillGroups(wide, [
        rating('A', 3),
        rating('B', 5),
        rating('C', 2),
        rating('D', 4),
        rating('E', 5),
        rating('F', 3),
        rating('G', 3),
      ]),
    );
    expect(strongest.map((s) => `${s.name}${s.level}`)).toEqual(['B5', 'E5', 'D4', 'A3', 'F3']);
  });

  it('names none below that', () => {
    expect(skillSummary(skillGroups(catalog, [rating('SQL', 2)])).strongest).toEqual([]);
  });
});

import type { PersonSkills, SkillCatalog } from '@intime/contracts';

/** Sample data of the skills pages: two people, two categories, one archived skill. */
export const uuid = (n: number) => `0192f5a0-0000-7000-8000-${String(n).padStart(12, '0')}`;
export const ME = { id: uuid(10), firstName: 'Maria', lastName: 'Mine' };
export const DAN = { id: uuid(70), firstName: 'Dan', lastName: 'Dev' };
export const REACT = uuid(201);
export const DOCKER = uuid(202);
export const OLD = uuid(203);

export const catalog = (o: Partial<SkillCatalog> = {}): SkillCatalog => ({
  canManage: false,
  categories: [
    {
      id: uuid(101),
      name: 'Languages',
      canDelete: false,
      skills: [
        { id: REACT, name: 'React', description: 'UI library', archived: false, canDelete: false },
        { id: OLD, name: 'Flash', description: null, archived: true, canDelete: false },
      ],
    },
    {
      id: uuid(102),
      name: 'Tools',
      canDelete: false,
      skills: [
        { id: DOCKER, name: 'Docker', description: null, archived: false, canDelete: false },
      ],
    },
  ],
  ...o,
});

export const rating = (skillId: string, level: number, o: object = {}) => ({
  skillId,
  level,
  assessedBy: ME,
  selfAssessed: true,
  assessedAt: '2026-10-20T10:00:00Z',
  ...o,
});
export const person = (o: Partial<PersonSkills> = {}): PersonSkills => ({
  employee: ME,
  ratings: [],
  canEdit: true,
  ...o,
});

/** The same catalog for somebody who keeps it. Only Docker was never rated, so only it can be deleted. */
export const managed = (cat: SkillCatalog = catalog()) =>
  catalog({
    canManage: true,
    categories: cat.categories.map((c) => ({
      ...c,
      canDelete: c.skills.length === 0,
      skills: c.skills.map((s) => ({ ...s, canDelete: s.id === DOCKER })),
    })),
  });

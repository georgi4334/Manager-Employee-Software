import type { Skill, SkillCatalog } from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { checkNames, readNames, sameName, splitArchived } from './catalog';

const skill = (name: string, archived = false): Skill => ({
  id: name,
  name,
  description: null,
  archived,
  canDelete: false,
});
const catalog: Pick<SkillCatalog, 'categories'> = {
  categories: [
    {
      id: 'l',
      name: 'Languages',
      canDelete: false,
      skills: [skill('React'), skill('Flash', true)],
    },
    { id: 't', name: 'Tools', canDelete: false, skills: [skill('Docker')] },
  ],
};

describe('typed names', () => {
  it('reads one name, or several with commas, semicolons or lines', () => {
    expect(readNames(' Vue ')).toEqual(['Vue']);
    expect(readNames('Vue, Angular;Svelte\nSolid js')).toEqual([
      'Vue',
      'Angular',
      'Svelte',
      'Solid js',
    ]);
  });

  it('leaves out blanks and repeated names', () => {
    expect(readNames('')).toEqual([]);
    expect(readNames(' , ;')).toEqual([]);
    expect(readNames('Vue, vue , VUE')).toEqual(['Vue']);
  });

  it('compares names without regard to case, as the server does', () => {
    expect(sameName('React', ' react ')).toBe(true);
    expect(sameName('React', 'React Native')).toBe(false);
  });
});

describe('what can be added', () => {
  it('keeps new names and points out the ones in any category, archived ones too', () => {
    expect(checkNames(catalog, [], 'Vue, react, FLASH, docker')).toEqual({
      fresh: ['Vue'],
      known: [skill('React'), skill('Flash', true), skill('Docker')],
      tooLong: [],
    });
  });

  it('says nothing about a name that is on the list already', () => {
    expect(checkNames(catalog, ['Vue'], 'vue, Go')).toEqual({
      fresh: ['Go'],
      known: [],
      tooLong: [],
    });
  });

  it('refuses names above the limit of the API, and takes the limit', () => {
    const limit = 'x'.repeat(60);
    expect(checkNames(catalog, [], `${limit}, ${limit}y`)).toEqual({
      fresh: [limit],
      known: [],
      tooLong: [`${limit}y`],
    });
  });
});

it('splits a category into skills in use and archived ones', () => {
  const { active, archived } = splitArchived(catalog.categories[0]!.skills);
  expect(active.map((s) => s.name)).toEqual(['React']);
  expect(archived.map((s) => s.name)).toEqual(['Flash']);
  expect(splitArchived([])).toEqual({ active: [], archived: [] });
});

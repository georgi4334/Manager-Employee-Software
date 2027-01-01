import type { SkillCatalog, SkillLevel, SkillRating } from '@intime/contracts';
import { foldText } from '@/utils/fold-text';
import { skillGroups, strongestFirst } from './my-skills';

/** What the list of people is narrowed to: everybody who has this skill, or any skill of this category. */
export interface SkillFilter {
  kind: 'skill' | 'category';
  id: string;
  name: string;
}

export interface Suggestion {
  kind: 'skill' | 'category' | 'person';
  id: string;
  name: string;
  /** The category of a skill. */
  detail?: string;
}

interface Person {
  id: string;
  firstName: string;
  lastName: string;
}

const LIMIT = { skill: 5, category: 2, person: 3 };
const TOP_SKILLS = 3;

/** The best matches of a kind: names that start with the text, then words that do, then the rest. */
function best(items: Suggestion[], text: string): Suggestion[] {
  const typed = foldText(text);
  const words = typed.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const rank = (name: string) =>
    name.startsWith(typed)
      ? 0
      : name.split(/\s+/).some((word) => word.startsWith(words[0]!))
        ? 1
        : 2;
  return items
    .map((item) => ({ item, name: foldText(item.name) }))
    .filter(({ name }) => words.every((word) => name.includes(word)))
    .sort((a, b) => rank(a.name) - rank(b.name))
    .map(({ item }) => item)
    .slice(0, items[0] ? LIMIT[items[0].kind] : 0);
}

/** What the typed text can mean: skills, then categories, then people from the list on the screen. */
export function suggestions(
  catalog: Pick<SkillCatalog, 'categories'>,
  people: readonly Person[],
  text: string,
): Suggestion[] {
  return [
    ...best(
      catalog.categories.flatMap(({ name: detail, skills }) =>
        skills.map(({ id, name }) => ({ kind: 'skill' as const, id, name, detail })),
      ),
      text,
    ),
    ...best(
      catalog.categories
        .filter(({ skills }) => skills.length > 0)
        .map(({ id, name }) => ({ kind: 'category' as const, id, name })),
      text,
    ),
    ...best(
      people.map(({ id, firstName, lastName }) => ({
        kind: 'person' as const,
        id,
        name: `${firstName} ${lastName}`,
      })),
      text,
    ),
  ];
}

/** What a person's card shows: how many skills they have, and the best of those that fit the filter. */
export function cardSkills(
  catalog: Pick<SkillCatalog, 'categories'>,
  ratings: readonly SkillRating[],
  filter: SkillFilter | null,
): { count: number; top: { id: string; name: string; level: SkillLevel }[] } {
  const groups = skillGroups(catalog, ratings, { canAdd: false });
  const fitting = groups.flatMap((group) =>
    filter?.kind === 'category' && filter.id !== group.id ? [] : group.skills,
  );
  return {
    count: groups.reduce((sum, group) => sum + group.count, 0),
    top: strongestFirst(
      filter?.kind === 'skill' ? fitting.filter((skill) => skill.id === filter.id) : fitting,
    ).slice(0, TOP_SKILLS),
  };
}

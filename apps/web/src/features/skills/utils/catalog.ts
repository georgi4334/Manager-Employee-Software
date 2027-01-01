import { MAX_SKILL_NAME, type Skill, type SkillCatalog } from '@intime/contracts';

type Catalog = Pick<SkillCatalog, 'categories'>;
export type CatalogCategory = SkillCatalog['categories'][number];

/** As the server compares names: without regard to case. */
export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** What was typed or pasted as single names: "React, Vue" are two. Repeated ones count once. */
export function readNames(text: string): string[] {
  return text
    .split(/[,;\n\t]/)
    .map((part) => part.trim())
    .filter(
      (name, index, all) => name && all.findIndex((other) => sameName(other, name)) === index,
    );
}

export interface NamesCheck {
  /** Can be added. */
  fresh: string[];
  /** Are in the catalog already, perhaps archived. */
  known: Skill[];
  tooLong: string[];
}

/** Sorts typed names into those that can be added and those that cannot; `picked` are on the list already. */
export function checkNames(catalog: Catalog, picked: readonly string[], text: string): NamesCheck {
  const skills = catalog.categories.flatMap((category) => category.skills);
  const result: NamesCheck = { fresh: [], known: [], tooLong: [] };
  for (const name of readNames(text)) {
    const known = skills.find((skill) => sameName(skill.name, name));
    if (known) result.known.push(known);
    else if (name.length > MAX_SKILL_NAME) result.tooLong.push(name);
    else if (!picked.some((other) => sameName(other, name))) result.fresh.push(name);
  }
  return result;
}

/** The skills of a category that can be added to people, and the ones put away. */
export const splitArchived = (skills: readonly Skill[]) => ({
  active: skills.filter((skill) => !skill.archived),
  archived: skills.filter((skill) => skill.archived),
});

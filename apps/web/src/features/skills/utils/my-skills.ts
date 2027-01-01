import type { SkillCatalog, SkillLevel, SkillRating } from '@intime/contracts';
import { foldText } from '@/utils/fold-text';

/** A level that is being saved; `null` removes it. */
export interface LevelChange {
  skillId: string;
  level: SkillLevel | null;
}

export interface SkillItem {
  id: string;
  name: string;
  description: string | null;
  archived: boolean;
  level: SkillLevel | null;
  /** Who set the level and when, only when it was somebody else than the person. */
  ratedBy: { name: string; at: string } | null;
}

export interface SkillGroup {
  id: string;
  name: string;
  skills: SkillItem[];
  /** How many of them the person has. */
  count: number;
}

/**
 * The catalog with one person's levels. A change on its way already counts (the last one per skill); who rated is
 * left out until the server says so. Without a level, archived skills are left out, and so are all others for somebody
 * who cannot add them; empty categories do not show.
 */
export function skillGroups(
  catalog: Pick<SkillCatalog, 'categories'>,
  ratings: readonly SkillRating[],
  { changes = [], canAdd = true }: { changes?: readonly LevelChange[]; canAdd?: boolean } = {},
): SkillGroup[] {
  const saved = new Map(ratings.map((rating) => [rating.skillId, rating]));
  const changed = new Map(changes.map((change) => [change.skillId, change.level]));
  return catalog.categories
    .map((category) => {
      const skills = category.skills
        .map((skill): SkillItem => {
          const rating = saved.get(skill.id);
          const change = changed.get(skill.id);
          const by = rating?.selfAssessed ? null : rating?.assessedBy;
          return {
            id: skill.id,
            name: skill.name,
            description: skill.description,
            archived: skill.archived,
            level: change !== undefined ? change : ((rating?.level as SkillLevel) ?? null),
            ratedBy:
              rating && by && change === undefined
                ? { name: `${by.firstName} ${by.lastName}`, at: rating.assessedAt }
                : null,
          };
        })
        .filter((skill) => skill.level !== null || (canAdd && !skill.archived));
      return {
        id: category.id,
        name: category.name,
        skills,
        count: skills.filter((skill) => skill.level !== null).length,
      };
    })
    .filter((group) => group.skills.length > 0);
}

/**
 * The skills a person has, and the ones to add. What was added on this visit comes last, right where it was tapped,
 * and stays there when it gets its level.
 */
export function splitSkills(
  skills: readonly SkillItem[],
  added: readonly string[],
): { own: SkillItem[]; others: SkillItem[] } {
  const rest = skills.filter((skill) => !added.includes(skill.id));
  return {
    own: [
      ...rest.filter((skill) => skill.level !== null),
      ...added.flatMap((id) => skills.filter((skill) => skill.id === id)),
    ],
    others: rest.filter((skill) => skill.level === null),
  };
}

/** What the search leaves; the count of a group stays that of the whole category. */
export function searchGroups(groups: readonly SkillGroup[], query: string): SkillGroup[] {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  return groups
    .map((group) => ({
      ...group,
      skills: group.skills.filter((skill) => {
        const text = foldText(`${skill.name} ${skill.description ?? ''} ${group.name}`);
        return words.every((word) => text.includes(word));
      }),
    }))
    .filter((group) => group.skills.length > 0);
}

/** From here on a skill may be named as a strength: "Proficient". */
const STRONG_LEVEL = 3;
const MAX_STRONGEST = 5;

export interface SkillSummary {
  /** How many skills the person has. */
  count: number;
  /** The best of them, best first. */
  strongest: { id: string; name: string; level: SkillLevel }[];
}

/** Skills with a level, best first, equal levels by name. */
export const strongestFirst = (skills: readonly SkillItem[]) =>
  skills
    .flatMap(({ id, name, level }) => (level === null ? [] : [{ id, name, level }]))
    .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));

export function skillSummary(groups: readonly SkillGroup[]): SkillSummary {
  return {
    count: groups.reduce((sum, group) => sum + group.count, 0),
    strongest: strongestFirst(groups.flatMap((group) => group.skills))
      .filter((skill) => skill.level >= STRONG_LEVEL)
      .slice(0, MAX_STRONGEST),
  };
}

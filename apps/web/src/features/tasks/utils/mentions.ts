import { commentParts, mentionToken, type TaskPerson } from '@intime/contracts';
import { foldText } from '@/utils/fold-text';

/**
 * In the box a mention is plain text, "@Mia Manager"; it is stored as the person (docs/adr/0053-comments-on-tasks.md).
 * Any name of the list after an @ is a mention, whether it was picked or typed.
 */
export interface Mentionable extends TaskPerson {
  /** The name in the box; people with the same name get a number. */
  label: string;
}

const MAX_SHOWN = 5;
const isWordCharacter = (character: string | undefined) => /[\p{L}\p{N}]/u.test(character ?? '');
/** A whole name stands there; capitals and accents do not matter, as in the list that is offered. */
const standsAt = (text: string, at: number, label: string) =>
  foldText(text.slice(at, at + label.length)) === foldText(label) &&
  !isWordCharacter(text[at + label.length]);

/** Everybody once, each with a name of their own. */
export function mentionables(...lists: (readonly TaskPerson[])[]): Mentionable[] {
  const seen = new Set<string>();
  const names = new Map<string, number>();
  return lists.flat().flatMap((person) => {
    if (seen.has(person.id)) return [];
    seen.add(person.id);
    const name = `${person.firstName} ${person.lastName}`;
    const count = (names.get(foldText(name)) ?? 0) + 1;
    names.set(foldText(name), count);
    return { ...person, label: count === 1 ? name : `${name} ${count}` };
  });
}

/** What is typed between an @ and the caret, and where that @ is; null when nobody is being mentioned there. */
export function mentionQuery(text: string, caret: number): { start: number; query: string } | null {
  if (caret < 1) return null;
  const start = text.lastIndexOf('@', caret - 1);
  if (start < 0 || isWordCharacter(text[start - 1])) return null; // an e-mail address is no mention
  const query = text.slice(start + 1, caret);
  return query.length > 60 || query.includes('\n') ? null : { start, query };
}

/**
 * The people to offer for it: names that start with it first, then last names. Nobody once a name is complete, unless a
 * longer one starts with it: then the complete one comes first, so Enter never makes somebody else of it.
 */
export function matchingPeople(people: readonly Mentionable[], query: string): Mentionable[] {
  const finished = people.some(
    ({ label }) => query.length > label.length && standsAt(query, 0, label),
  );
  if (finished || query.startsWith(' ')) return [];
  const words = foldText(query);
  const complete = people.filter(({ label }) => foldText(label) === words);
  const rest = people.filter((person) => !complete.includes(person));
  const starts = rest.filter(({ label }) => foldText(label).startsWith(words));
  const inside = rest.filter(
    (person) => !starts.includes(person) && foldText(person.label).includes(` ${words}`),
  );
  const others = [...starts, ...inside];
  return others.length > 0 ? [...complete, ...others].slice(0, MAX_SHOWN) : [];
}

/** The text of the box as it is stored: names after an @ become the person. */
export function withTokens(text: string, people: readonly Mentionable[]): string {
  const longestFirst = [...people].sort((a, b) => b.label.length - a.label.length);
  let result = '';
  for (let at = 0; at < text.length;) {
    const person =
      text[at] === '@' && !isWordCharacter(text[at - 1])
        ? longestFirst.find(({ label }) => standsAt(text, at + 1, label))
        : undefined;
    result += person ? mentionToken(person.id) : text[at];
    at += person ? 1 + person.label.length : 1;
  }
  return result;
}

/** Whether a stored text has an @ with a name behind it that is not a person yet. */
export const hasOpenMention = (stored: string) => /(^|[^\p{L}\p{N}])@\p{L}/u.test(stored);

/** A stored comment as the text of the box. */
export const withNames = (text: string, people: readonly Mentionable[]): string =>
  commentParts(text)
    .map((part) => {
      if ('text' in part) return part.text;
      const person = people.find(({ id }) => id === part.mention);
      return person ? `@${person.label}` : mentionToken(part.mention);
    })
    .join('');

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

/** Everybody once, each with a name of their own. */
export function mentionables(...lists: (readonly TaskPerson[])[]): Mentionable[] {
  const seen = new Set<string>();
  const names = new Map<string, number>();
  return lists.flat().flatMap((person) => {
    if (seen.has(person.id)) return [];
    seen.add(person.id);
    const name = `${person.firstName} ${person.lastName}`;
    const count = (names.get(name) ?? 0) + 1;
    names.set(name, count);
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

/** The people to offer for it: names that start with it first, then last names; nobody once a name is complete. */
export function matchingPeople(people: readonly Mentionable[], query: string): Mentionable[] {
  const complete = people.some(
    ({ label }) =>
      query.startsWith(label) &&
      query.length > label.length &&
      !isWordCharacter(query[label.length]),
  );
  if (complete || query.startsWith(' ')) return [];
  const words = foldText(query);
  const rest = people.filter(({ label }) => foldText(label) !== words);
  const starts = rest.filter(({ label }) => foldText(label).startsWith(words));
  const inside = rest.filter(
    (person) => !starts.includes(person) && foldText(person.label).includes(` ${words}`),
  );
  return [...starts, ...inside].slice(0, MAX_SHOWN);
}

/** The text of the box as it is stored: names after an @ become the person. */
export function withTokens(text: string, people: readonly Mentionable[]): string {
  const longestFirst = [...people].sort((a, b) => b.label.length - a.label.length);
  let result = '';
  for (let at = 0; at < text.length;) {
    const person =
      text[at] === '@' && !isWordCharacter(text[at - 1])
        ? longestFirst.find(
            ({ label }) =>
              text.startsWith(label, at + 1) && !isWordCharacter(text[at + 1 + label.length]),
          )
        : undefined;
    result += person ? mentionToken(person.id) : text[at];
    at += person ? 1 + person.label.length : 1;
  }
  return result;
}

/** A stored comment as the text of the box. */
export const withNames = (text: string, people: readonly Mentionable[]): string =>
  commentParts(text)
    .map((part) => {
      if ('text' in part) return part.text;
      const person = people.find(({ id }) => id === part.mention);
      return person ? `@${person.label}` : mentionToken(part.mention);
    })
    .join('');

/** Lower case without accents, so "Ünal" matches "unal" and "Ива" matches "ива". */
export const normalize = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

const words = (text: string) => normalize(text).split(/\s+/).filter(Boolean);

/**
 * How well `query` matches `text` (docs/adr/0039-command-palette.md): every typed word must occur; a word that
 * starts a word of the text scores 2, one inside a word 1, and the text starting with the query adds 1.
 * 0 means no match. An empty query matches everything with 1.
 */
export function matchScore(query: string, text: string): number {
  const typed = words(query);
  if (typed.length === 0) return 1;
  const target = normalize(text);
  const targetWords = target.split(/[\s›/,.\-–:()]+/).filter(Boolean);
  let score = 0;
  for (const word of typed) {
    if (targetWords.some((w) => w.startsWith(word))) score += 2;
    else if (target.includes(word)) score += 1;
    else return 0;
  }
  return target.startsWith(typed.join(' ')) ? score + 1 : score;
}

/** The entries that match, best first; ties keep their order. */
export function rank<T>(query: string, entries: readonly T[], text: (entry: T) => string): T[] {
  return entries
    .map((entry, index) => ({ entry, index, score: matchScore(query, text(entry)) }))
    .filter((e) => e.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((e) => e.entry);
}

const WORD_START = /[\s›/,.\-–:()]/;

/** The folded text (as `normalize`, untrimmed) with, per folded code unit, where it came from in the original. */
function fold(text: string) {
  let value = '';
  const from: number[] = [];
  const to: number[] = [];
  let index = 0;
  for (const char of text) {
    const folded = char.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    for (let k = 0; k < folded.length; k++) {
      value += folded[k];
      from.push(index);
      to.push(index + char.length);
    }
    index += char.length;
  }
  return { value, from, to };
}

/**
 * Where the typed words occur in `text`, as `[start, end)` ranges of the original text, for highlighting. Same rules
 * as `matchScore`: accent- and case-insensitive, a word start preferred over a hit inside a word. Nothing when a
 * word does not occur (the entry would not match) or nothing is typed.
 */
export function matchRanges(query: string, text: string): [number, number][] {
  const typed = words(query);
  if (typed.length === 0) return [];
  const { value, from, to } = fold(text);
  const ranges: [number, number][] = [];
  for (const word of typed) {
    let found = -1;
    for (let at = value.indexOf(word); at !== -1; at = value.indexOf(word, at + 1)) {
      if (found === -1) found = at;
      if (at === 0 || WORD_START.test(value[at - 1] ?? '')) {
        found = at;
        break;
      }
    }
    if (found === -1) return [];
    ranges.push([from[found]!, to[found + word.length - 1]!]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const range of ranges) {
    const last = merged.at(-1);
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([...range]);
  }
  return merged;
}

import type { Skill, SkillCatalog } from '@intime/contracts';
import { useState } from 'react';
import { checkNames } from '../utils/catalog';

/** Names typed one after the other, or pasted as a list: each one that is new joins `names`. */
export function useSkillNames(
  catalog: SkillCatalog,
  names: readonly string[],
  onNames: (names: string[]) => void,
) {
  const [text, setText] = useState('');
  const [tooLong, setTooLong] = useState(false);
  /** Left out of the last entry, because the catalog has them. */
  const [known, setKnown] = useState<readonly Skill[]>([]);

  /** Takes over what is typed. False: some of it cannot be added; `known` and `tooLong` say why. */
  const take = (typed = text): boolean => {
    const check = checkNames(catalog, names, typed);
    if (check.fresh.length > 0) onNames([...names, ...check.fresh]);
    // Only a name that is too long stays, to be shortened.
    setText(check.tooLong[0] ?? '');
    setTooLong(check.tooLong.length > 0);
    setKnown(check.known);
    return check.known.length === 0 && check.tooLong.length === 0;
  };

  return {
    text,
    tooLong,
    known,
    take,
    type: (value: string) => {
      if (/[,;]/.test(value)) {
        take(value);
        return;
      }
      // The space after a comma belongs to no name.
      setText(value.trimStart());
      setTooLong(false);
    },
    /** How many skills there are with the one that is still in the box. */
    count: names.length + checkNames(catalog, names, text).fresh.length,
  };
}

export type SkillNames = ReturnType<typeof useSkillNames>;

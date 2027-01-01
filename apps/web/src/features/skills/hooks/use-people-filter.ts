import { useEffect, useState } from 'react';
import type { PeopleParams } from '../api/keys';
import type { SkillFilter } from '../utils/people-search';

/** The state of the People list: the typed name, one skill or category, the lowest level of a skill, the page. */
export function usePeopleFilter() {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<SkillFilter | null>(null);
  const [minLevel, setMinLevel] = useState('');
  const [page, setPage] = useState(1);
  // Only a changed search goes back to page 1: on opening the page nothing was typed, and a quick
  // "Next" must not be undone 300 ms later.
  useEffect(() => {
    if (text === q) return;
    const timer = setTimeout(() => {
      setQ(text);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [text, q]);

  const narrow = (next: SkillFilter | null) => {
    setFilter(next);
    setMinLevel('');
    setPage(1);
  };
  const params: PeopleParams = {
    q,
    categoryId: filter?.kind === 'category' ? filter.id : '',
    skillId: filter?.kind === 'skill' ? filter.id : '',
    minLevel,
    page,
  };
  return {
    params,
    text,
    /** Typing waits for the next letter; an emptied box shows everybody again at once. */
    setText: (next: string) => {
      setText(next);
      if (next === '' && q !== '') {
        setQ('');
        setPage(1);
      }
    },
    filter,
    /** What was typed has become the filter, so the box is empty again, at once. */
    pick: (next: SkillFilter) => {
      narrow(next);
      setText('');
      setQ('');
    },
    clear: () => narrow(null),
    minLevel,
    setMinLevel: (level: string) => {
      setMinLevel(level);
      setPage(1);
    },
    setPage,
  };
}

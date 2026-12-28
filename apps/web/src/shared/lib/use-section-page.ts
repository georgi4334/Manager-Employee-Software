import { useCallback, useState } from 'react';

/**
 * The page number of a paged list that belongs to a section (a tab, a filter in the address). Every change of the
 * section starts at page 1, also when it comes from the side menu or returns to a section seen before.
 */
export function useSectionPage(section: string): [number, (page: number) => void] {
  const [current, setCurrent] = useState({ section, page: 1 });
  const changed = current.section !== section;
  // Forgotten while rendering, so nothing asks for the old page of the new section.
  if (changed) setCurrent({ section, page: 1 });
  const setPage = useCallback((page: number) => setCurrent((now) => ({ ...now, page })), []);
  return [changed ? 1 : current.page, setPage];
}

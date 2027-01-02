import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { getUnreadCountQueryOptions } from '../api/get-unread-count';

/**
 * The unread count and what is new since the page was opened: `id` grows with every arrival, `added` says how many
 * came. The first answer is not news, and neither is something the person marked unread themselves. One that took the
 * place of an unread one leaves the count as it was; the newest one tells (ADR 0053).
 */
export function useArrivals() {
  const { data: count } = useQuery(getUnreadCountQueryOptions());
  const [seen, setSeen] = useState(count);
  const [news, setNews] = useState({ id: 0, added: 0 });
  const counted = count?.unread !== seen?.unread;
  if (count && (counted || count.latest?.id !== seen?.latest?.id)) {
    // `own` belongs to the change of the count it caused, and waits for it
    setSeen(counted || !seen ? count : { ...seen, latest: count.latest });
    if (seen) {
      const added = counted ? count.unread - seen.unread - (count.own - seen.own) : 0;
      const newer = count.latest && !count.latest.read && count.latest.id > (seen.latest?.id ?? '');
      if (added > 0 || newer) setNews({ id: news.id + 1, added: Math.max(1, added) });
    }
  }
  return { unread: count?.unread ?? 0, news };
}

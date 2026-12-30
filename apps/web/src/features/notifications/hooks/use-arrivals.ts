import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { getUnreadCountQueryOptions } from '../api/get-unread-count';

/**
 * The unread count and what is new since the page was opened: `id` grows with every arrival, `added` says how many
 * came. The first answer is not news, and neither is something the person marked unread themselves.
 */
export function useArrivals() {
  const { data: count } = useQuery(getUnreadCountQueryOptions());
  const [seen, setSeen] = useState(count);
  const [news, setNews] = useState({ id: 0, added: 0 });
  if (count && count.unread !== seen?.unread) {
    setSeen(count);
    const added = seen ? count.unread - seen.unread - (count.own - seen.own) : 0;
    if (added > 0) setNews({ id: news.id + 1, added });
  }
  return { unread: count?.unread ?? 0, news };
}

import { useSearchParams } from 'react-router';
import type { AuditFilters } from '../api/keys';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const UUID = /^[0-9a-f-]{36}$/i;

/** The filters live in the address, so a filtered view can be shared or reloaded. */
export function useFilters() {
  const [params, setParams] = useSearchParams();
  const read = (key: string, pattern?: RegExp) => {
    const value = params.get(key) ?? undefined;
    return value && (!pattern || pattern.test(value)) ? value : undefined;
  };
  const page = Math.max(1, Number(params.get('page')) || 1);
  const filters: AuditFilters = {
    area: read('area'),
    from: read('from', DAY),
    to: read('to', DAY),
    entityId: read('entity', UUID),
    actorUserId: read('actor', UUID),
    page,
  };
  const set = (changes: Record<string, string | undefined>, keepPage = false) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        if (!keepPage) next.delete('page');
        return next;
      },
      { replace: true },
    );
  };
  return { filters, set };
}

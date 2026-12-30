import { MAX_ATTENDEES } from '@intime/contracts';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOwnEmployee } from '@/api/employees/get-own-employee';
import { useChart } from '@/api/organization/get-chart';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { initials } from '@/components/ui/tiles';

const SHOWN = 5;

interface GuestPickerProps {
  value: string[];
  onChange: (ids: string[]) => void;
}

function Face({ person }: { person: { firstName: string; lastName: string } }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground"
    >
      {initials(person.firstName, person.lastName)}
    </span>
  );
}

/** Pick colleagues from the organization chart by name. Who may be invited is decided by the server. */
export function GuestPicker({ value, onChange }: GuestPickerProps) {
  const { t } = useTranslation('calendar');
  const chart = useChart();
  const own = useOwnEmployee();
  const [query, setQuery] = useState('');
  const people = (chart.data?.nodes ?? []).filter((n) => n.id !== own.data?.id);
  const name = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`;
  const selected = value
    .map((id) => people.find((p) => p.id === id))
    .filter((p) => p !== undefined);
  const needle = query.trim().toLocaleLowerCase();
  const matches = needle
    ? people
        .filter((p) => !value.includes(p.id) && name(p).toLocaleLowerCase().includes(needle))
        .slice(0, SHOWN)
    : [];
  const full = value.length >= MAX_ATTENDEES;
  const add = (id: string) => {
    onChange([...value, id]);
    setQuery('');
  };

  return (
    <div className="space-y-2">
      <Field
        label={t('guests.search')}
        hint={full ? t('guests.limit', { count: MAX_ATTENDEES }) : undefined}
      >
        {(field) => (
          <Input
            {...field}
            type="search"
            autoComplete="off"
            value={query}
            disabled={full}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              // Enter picks the first match; it must not send the form.
              e.preventDefault();
              if (matches[0]) add(matches[0].id);
            }}
          />
        )}
      </Field>
      {needle && matches.length === 0 && <p className="text-sm">{t('guests.noMatch')}</p>}
      {matches.length > 0 && (
        <ul className="divide-y divide-border" aria-label={t('guests.results')}>
          {matches.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                aria-label={t('guests.add', { name: name(p) })}
                onClick={() => add(p.id)}
                className="flex min-h-12 w-full items-center gap-3 rounded-md px-2 text-left text-sm font-medium hover:bg-accent"
              >
                <Face person={p} />
                <span className="min-w-0 flex-1 break-words">{name(p)}</span>
                <Plus className="size-4 shrink-0" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {selected.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label={t('guests.label')}>
          {selected.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                aria-label={t('guests.remove', { name: name(p) })}
                onClick={() => onChange(value.filter((id) => id !== p.id))}
                className="flex min-h-11 items-center gap-2 rounded-full border border-border pl-1.5 pr-3 text-sm font-medium hover:bg-accent"
              >
                <Face person={p} />
                {name(p)}
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

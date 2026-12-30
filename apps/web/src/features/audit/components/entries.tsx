import { type AuditEntry, utcToZoned } from '@intime/contracts';
import { Cog, UserRound, ChevronDown, History, IdCard, ListFilter } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { paths } from '@/config/paths';
import { useTimeZone } from '@/hooks/use-today';
import { cn } from '@/utils/cn';
import { formatDay } from '@/utils/format';
import { AREA_ICON, TONE_DOT, actionTone } from '../utils/appearance';
import { Recorded } from './recorded';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');

export function Entries({
  items,
  onFilter,
}: {
  items: AuditEntry[];
  onFilter: (changes: Record<string, string | undefined>) => void;
}) {
  const { t, i18n } = useTranslation('audit');
  const language = i18n.resolvedLanguage ?? 'en';
  const zone = useTimeZone();
  const days = useMemo(() => {
    const byDay = new Map<string, { entry: AuditEntry; time: string }[]>();
    for (const entry of items) {
      const local = utcToZoned(entry.at, zone);
      const list = byDay.get(local.date) ?? [];
      list.push({ entry, time: local.time });
      byDay.set(local.date, list);
    }
    return [...byDay.entries()];
  }, [items, zone]);

  return (
    <div className="space-y-6" aria-label={t('list')} role="region">
      {days.map(([date, entries]) => (
        <section key={date} aria-labelledby={`audit-day-${date}`} className="space-y-3">
          <h2 id={`audit-day-${date}`} className="text-sm font-semibold text-muted-foreground">
            {formatDay(date, language, { dateStyle: 'full' })}
          </h2>
          {/* A timeline: a thin line down the day, one dot per entry. */}
          <ul className="relative space-y-3 before:absolute before:inset-y-2 before:left-[0.4375rem] before:w-px before:bg-border">
            {entries.map(({ entry, time }) => (
              <EntryRow key={entry.id} entry={entry} time={time} onFilter={onFilter} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function EntryRow({
  entry,
  time,
  onFilter,
}: {
  entry: AuditEntry;
  time: string;
  onFilter: (changes: Record<string, string | undefined>) => void;
}) {
  const { t } = useTranslation('audit');
  const [group, verb] = entry.action.split('.');
  // Action texts are keyed by the catalog in contracts; the key is built from the stored action.
  const label = (t as unknown as (key: string, options: { defaultValue: string }) => string)(
    `actions.${group}.${verb}`,
    { defaultValue: t('unknownAction') },
  );
  const actor = entry.actor;
  const system = actor.userId === null;
  const who = system ? t('system') : (actor.name ?? t('unknownPerson'));
  const subjectName = entry.subject ? (entry.subject.name ?? t('erasedPerson')) : null;
  const hasData = entry.before !== null || entry.after !== null;
  const Icon = AREA_ICON[entry.area];

  return (
    <li className="relative pl-7">
      <span
        aria-hidden="true"
        className={cn(
          'absolute left-0 top-5 size-[0.9375rem] rounded-full border-[3px] border-background',
          TONE_DOT[actionTone(entry.action)],
        )}
      />
      <article className="glass rounded-xl" aria-label={label}>
        <details className="group">
          <summary className="flex cursor-pointer list-none items-start gap-3 rounded-xl p-3 sm:p-4 [&::-webkit-details-marker]:hidden">
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand/12 text-primary"
            >
              <Icon className="size-5" />
            </span>
            <span className="min-w-0 flex-1 space-y-1">
              <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="font-semibold">{label}</span>
                <span className="text-xs text-muted-foreground">{t(`areas.${entry.area}`)}</span>
              </span>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="flex size-6 items-center justify-center rounded-full bg-surface-muted text-[0.625rem] font-bold text-foreground"
                  >
                    {system ? (
                      <Cog className="size-3.5" />
                    ) : actor.name ? (
                      initials(actor.name)
                    ) : (
                      <UserRound className="size-3.5" />
                    )}
                  </span>
                  <span className="sr-only">{t('by')} </span>
                  {who}
                </span>
                {subjectName && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs">
                    {t('about', { name: subjectName })}
                  </span>
                )}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1">
              <time dateTime={entry.at} className="text-sm font-medium tabular-nums">
                {time}
              </time>
              <span className="inline-flex min-h-6 items-center gap-0.5 text-xs font-medium text-primary">
                {t('details')}
                <ChevronDown
                  className="size-3.5 transition-transform duration-200 group-open:rotate-180"
                  aria-hidden="true"
                />
              </span>
            </span>
          </summary>
          <div className="space-y-3 border-t border-border/70 px-3 pb-3 pt-3 sm:px-4 sm:pb-4 sm:pl-[4.25rem]">
            {hasData ? (
              <Recorded before={entry.before} after={entry.after} />
            ) : (
              <p className="text-sm text-muted-foreground">{t('noDetails')}</p>
            )}
            <div className="flex flex-wrap gap-2">
              {entry.entityId && (
                <Button variant="secondary" onClick={() => onFilter({ entity: entry.entityId! })}>
                  <History className="size-4" aria-hidden="true" />
                  {t('historyOf')}
                </Button>
              )}
              {actor.employeeId && (
                <Button asChild variant="ghost">
                  <Link to={paths.employees.detail.getHref(actor.employeeId)}>
                    <IdCard className="size-4" aria-hidden="true" />
                    {t('profileOf', { name: who })}
                  </Link>
                </Button>
              )}
              {entry.subject?.name && entry.entityId && (
                <Button asChild variant="ghost">
                  <Link to={paths.employees.detail.getHref(entry.entityId)}>
                    <IdCard className="size-4" aria-hidden="true" />
                    {t('profileOf', { name: entry.subject.name })}
                  </Link>
                </Button>
              )}
              {actor.userId && (
                <Button variant="ghost" onClick={() => onFilter({ actor: actor.userId! })}>
                  <ListFilter className="size-4" aria-hidden="true" />
                  {t('byThisPerson')}
                </Button>
              )}
            </div>
          </div>
        </details>
      </article>
    </li>
  );
}

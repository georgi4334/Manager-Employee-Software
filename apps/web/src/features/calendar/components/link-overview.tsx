import {
  CALENDAR_LINK_KINDS,
  MAX_CALENDAR_LINKS,
  type CalendarLink,
  type CalendarLinkKind,
} from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { useCalendarLinks } from '../api/get-calendar-links';
import { useCalendarErrors } from '../hooks/use-calendar-errors';
import { LINK_ICON } from '../utils/link-kinds';
import { LinkRow } from './link-row';

/** The connected calendars and, below them, what else can be connected. */
export function LinkOverview({
  onAdd,
  onEdit,
  onEnd,
}: {
  onAdd: (kind: CalendarLinkKind) => void;
  onEdit: (link: CalendarLink) => void;
  onEnd: (link: CalendarLink) => void;
}) {
  const { t } = useTranslation('calendar');
  const errors = useCalendarErrors();
  const query = useCalendarLinks();

  if (query.isPending) {
    return (
      <SkeletonGroup label={t('loading')} className="space-y-3">
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </SkeletonGroup>
    );
  }
  if (!query.data) return <Alert tone="danger">{errors.apiError(query.error)}</Alert>;
  const { items, enabled } = query.data;
  const twice = (kind: CalendarLinkKind) => items.filter((link) => link.kind === kind).length > 1;

  return (
    <div className="space-y-4">
      {!enabled && <Alert>{t('connect.off')}</Alert>}
      {items.length > 0 && (
        <ul aria-label={t('connect.connected')} className="space-y-2">
          {items.map((link) => (
            <LinkRow
              key={link.id}
              link={link}
              dated={twice(link.kind)}
              onEdit={() => onEdit(link)}
              onEnd={() => onEnd(link)}
            />
          ))}
        </ul>
      )}
      {enabled && items.length >= MAX_CALENDAR_LINKS && (
        <p className="text-sm text-muted-foreground">
          {t('connect.full', { max: MAX_CALENDAR_LINKS })}
        </p>
      )}
      {enabled && items.length < MAX_CALENDAR_LINKS && (
        <section aria-labelledby="connect-add" className="space-y-2">
          <h3 id="connect-add" className="text-sm font-medium">
            {t('connect.add')}
          </h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {CALENDAR_LINK_KINDS.map((kind) => {
              const Icon = LINK_ICON[kind];
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => onAdd(kind)}
                  className="flex min-h-24 min-w-0 flex-col items-center justify-center gap-2 rounded-xl border border-border bg-surface p-3 text-center text-sm font-medium transition-colors hover:border-primary/40 hover:bg-accent hover:text-accent-foreground"
                >
                  <Icon className="size-6 text-primary" aria-hidden="true" />
                  <span className="max-w-full break-words">{t(`connect.kinds.${kind}`)}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

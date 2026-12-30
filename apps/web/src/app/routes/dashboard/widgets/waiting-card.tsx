import { Inbox } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useInbox, countByKind, countLate, INBOX_KINDS } from '@/app/inbox/use-inbox';
import { CountUp } from '@/components/ui/count-up';
import { LateBadge } from '@/components/ui/late-badge';
import { paths } from '@/config/paths';
import { HBars } from '@/features/dashboard/components/charts/h-bars';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { Muted } from '@/features/dashboard/components/ui';
import { useToday } from '@/hooks/use-today';
import { formatNumber } from '@/utils/format';
import { useLang, Card, State } from './widget-parts';

/* ---------- cards ---------- */

/** Everything waiting for the user, by kind, the longest list first (docs/adr/0038-waiting-for-me.md). */
export function WaitingCard() {
  const { t, language } = useLang();
  const { t: ti } = useTranslation('inbox');
  const span = useWidgetSpan();
  const today = useToday();
  const inbox = useInbox();
  const counts = countByKind(inbox.items);
  const late = countLate(inbox.items, today);
  const kinds = INBOX_KINDS.filter((k) => counts[k] > 0).sort((a, b) => counts[b] - counts[a]);
  const lateTotal = kinds.reduce((sum, k) => sum + late[k], 0);
  const shown = span === 1 ? kinds.slice(0, 3) : kinds;
  return (
    <Card id="waiting" icon={Inbox} to={paths.inbox.getHref()}>
      <State
        query={{
          isPending: inbox.isPending && inbox.items.length === 0,
          isError: Boolean(inbox.error),
        }}
      >
        {kinds.length === 0 ? (
          <Muted>{t('widgets.waiting.empty')}</Muted>
        ) : (
          <div className="space-y-3">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-2xl font-semibold tabular-nums">
                <CountUp value={inbox.items.length} />
              </span>
              <span className="text-sm text-muted-foreground">
                {t('widgets.waiting.total', { count: inbox.items.length })}
              </span>
              {lateTotal > 0 && (
                <LateBadge className="self-center">
                  {t('widgets.waiting.late', { count: lateTotal })}
                </LateBadge>
              )}
            </p>
            <HBars
              max={Math.max(...kinds.map((k) => counts[k]))}
              items={shown.map((kind) => ({
                key: kind,
                label: ti(`group.${kind}`),
                value: counts[kind],
                text: formatNumber(counts[kind], language),
                tone: late[kind] > 0 ? 'danger' : 'neutral',
                note:
                  late[kind] > 0 ? (
                    <LateBadge>{t('widgets.waiting.late', { count: late[kind] })}</LateBadge>
                  ) : undefined,
              }))}
            />
            {kinds.length > shown.length && (
              <p className="text-xs text-muted-foreground">
                {t('moreRows', { count: kinds.length - shown.length })}
              </p>
            )}
          </div>
        )}
      </State>
    </Card>
  );
}

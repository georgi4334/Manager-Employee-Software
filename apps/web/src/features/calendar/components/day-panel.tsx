import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { cn } from '@/utils/cn';
import { formatDay } from '@/utils/format';
import { groupDay } from '../utils/day-groups';
import type { CalendarItem } from '../utils/items';
import { PanelItem } from './panel-item';

/** From which width the panel stands beside its grid: it then takes the grid's height and scrolls inside it. */
const BESIDE = {
  xl: {
    frame: 'xl:relative xl:border-l xl:border-t-0 xl:pt-0',
    section: 'xl:absolute xl:inset-y-0 xl:left-5 xl:right-0',
    list: 'xl:overflow-y-auto',
  },
  '2xl': {
    frame: '2xl:relative 2xl:border-l 2xl:border-t-0 2xl:pt-0',
    section: '2xl:absolute 2xl:inset-y-0 2xl:left-5 2xl:right-0',
    list: '2xl:overflow-y-auto',
  },
} as const;

/** The picked day beside its grid: holidays, events along the hours, who is away. Every item opens its dialog. */
export function DayPanel({
  date,
  items,
  loading,
  beside,
  onStep,
  onOpen,
  onAdd,
}: {
  date: string;
  items: readonly CalendarItem[];
  loading: boolean;
  beside: keyof typeof BESIDE;
  /** Steps to the day before or after; without it the page header already names the day. */
  onStep?: (direction: -1 | 1) => void;
  onOpen: (item: CalendarItem, date: string) => void;
  onAdd: () => void;
}) {
  const { t, i18n } = useTranslation('calendar');
  const language = i18n.resolvedLanguage ?? 'en';
  const groups = groupDay(items, date);

  return (
    <div className={cn('border-t border-border pt-4', BESIDE[beside].frame)}>
      <section
        aria-label={formatDay(date, language, { dateStyle: 'full' })}
        className={cn('flex min-h-0 flex-col gap-4', BESIDE[beside].section)}
      >
        {onStep && (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold leading-tight first-letter:uppercase">
                {formatDay(date, language, { weekday: 'long' })}
              </h2>
              <p className="text-sm">{formatDay(date, language, { dateStyle: 'long' })}</p>
            </div>
            <div className="flex shrink-0">
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('nav.previousDay')}
                onClick={() => onStep(-1)}
              >
                <ChevronLeft className="size-5" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('nav.nextDay')}
                onClick={() => onStep(1)}
              >
                <ChevronRight className="size-5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}

        {loading ? (
          <SkeletonGroup label={t('loading')} className="space-y-4">
            {[0, 1].map((n) => (
              <div key={n} className="space-y-2">
                <Skeleton className="h-1.5 w-full" />
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            ))}
          </SkeletonGroup>
        ) : groups.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm">{t('day.empty')}</p>
            <Button variant="secondary" aria-haspopup="dialog" onClick={onAdd}>
              <Plus className="size-4" aria-hidden="true" />
              {t('day.add')}
            </Button>
          </div>
        ) : (
          // The margin leaves room for the focus outline, which the scroll box would cut off.
          <div className={cn('-m-1 min-h-0 space-y-5 p-1', BESIDE[beside].list)}>
            {groups.map((group) => (
              <div key={group.key}>
                <h3 className="text-sm font-semibold">
                  {group.key === 'events' ? t('day.events') : t(`layers.${group.key}`)}
                </h3>
                <ul className="divide-y divide-border">
                  {group.items.map((item) => (
                    <PanelItem key={item.key} item={item} date={date} onOpen={onOpen} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

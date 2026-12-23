import {
  WORKDAY_MINUTES,
  type AttendanceDayLevel,
  type AttendanceDaySummary,
} from '@intime/contracts';
import { AlertTriangle, CheckCircle2, Clock, TrendingUp, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/cn';
import { TargetBar, type BarTone } from '@/shared/ui/progress';
import { useDuration } from './RecordRow';

/**
 * One hue per level so neighbours never blur together: in progress blue, short red, almost amber, complete green,
 * overtime violet. `pill` is the outlined chip, `fill` the solid colour (status bar, icon circle) and `onFill` the
 * icon colour on it, `text` the colour of a figure; the level is always written in words too.
 */
export const LEVEL_STYLE: Record<
  AttendanceDayLevel,
  { bar: BarTone; pill: string; text: string; fill: string; onFill: string; icon: typeof Clock }
> = {
  in_progress: {
    bar: 'info',
    pill: 'border-info/40 text-info',
    text: 'text-info',
    fill: 'bg-info',
    onFill: 'text-info-foreground',
    icon: Clock,
  },
  short: {
    bar: 'danger',
    pill: 'border-danger/40 text-danger',
    text: 'text-danger',
    fill: 'bg-danger',
    onFill: 'text-danger-foreground',
    icon: AlertTriangle,
  },
  almost: {
    bar: 'warning',
    pill: 'border-warning/40 text-warning',
    text: 'text-warning',
    fill: 'bg-warning',
    onFill: 'text-warning-foreground',
    icon: TriangleAlert,
  },
  complete: {
    bar: 'success',
    pill: 'border-success/40 text-success',
    text: 'text-success',
    fill: 'bg-success',
    onFill: 'text-success-foreground',
    icon: CheckCircle2,
  },
  over: {
    bar: 'overtime',
    pill: 'border-overtime/40 text-overtime',
    text: 'text-overtime',
    fill: 'bg-overtime',
    onFill: 'text-overtime-foreground',
    icon: TrendingUp,
  },
};

/** The day's state in words with an icon; colour is never the only signal. */
export function LevelPill({ level }: { level: AttendanceDayLevel }) {
  const { t } = useTranslation('attendance');
  const { pill, icon: Icon } = LEVEL_STYLE[level];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full border bg-surface px-2.5 py-0.5 text-xs font-semibold',
        pill,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {t(`level.${level}`)}
    </span>
  );
}

/**
 * The day's target as a target line (ADR 0033): the fill stops at the marker or runs past it striped. Decoration
 * only: the minutes, the target and the level are written under it (`ProgressText`).
 */
export function ProgressLine({
  minutes,
  level,
  target = WORKDAY_MINUTES,
  className,
}: {
  minutes: number;
  level: AttendanceDayLevel;
  /** 0 on a weekend: the line only shows that time was recorded on a day off. */
  target?: number;
  className?: string;
}) {
  return (
    <div className={cn('space-y-1', className)}>
      <TargetBar
        value={minutes}
        target={target}
        tone={LEVEL_STYLE[level].bar}
        scale={target > 0 ? undefined : WORKDAY_MINUTES}
      />
      <ProgressText minutes={minutes} level={level} target={target} />
    </div>
  );
}

/** "5 h 40 min of 8 h" with what is missing or over, in words. */
export function ProgressText({
  minutes,
  level,
  target,
  extra,
}: {
  minutes: number;
  level: AttendanceDayLevel;
  target: number;
  /** More facts on the same line (breaks, when the target is reached). */
  extra?: readonly string[];
}) {
  const { t } = useTranslation('attendance');
  const duration = useDuration();
  const over = minutes - target;
  return (
    <p className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
      <span>
        {target === 0
          ? t('dayOff', { duration: duration(minutes) })
          : t('progress', { done: duration(minutes), target: duration(target) })}
      </span>
      {extra?.map((text) => (
        <span key={text}>{text}</span>
      ))}
      {level === 'over' && target > 0 && (
        <span className="font-medium text-danger">{t('overBy', { duration: duration(over) })}</span>
      )}
      {(level === 'short' || level === 'almost') && (
        <span>{t('missing', { duration: duration(-over) })}</span>
      )}
    </p>
  );
}

const SUMMARY_ORDER: AttendanceDayLevel[] = ['complete', 'almost', 'short', 'over', 'in_progress'];

/**
 * The period at a glance: the recorded total, how many days and the average day, a bar of the days by status and one
 * tile per status with its count. The bar is decoration (`aria-hidden`); every number is written out.
 */
export function PeriodSummary({ summary }: { summary: AttendanceDaySummary }) {
  const { t } = useTranslation('attendance');
  const duration = useDuration();
  const levels = SUMMARY_ORDER.filter((level) => summary.levels[level] > 0);
  // a running day has no total yet, so it does not pull the average down
  const finished = summary.days - summary.levels.in_progress;
  return (
    <section aria-label={t('summary.title')} className="space-y-4 rounded-xl glass p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <p className="text-sm text-muted-foreground">{t('summary.recorded')}</p>
          <p className="text-3xl font-semibold tabular-nums">{duration(summary.minutes)}</p>
        </div>
        <dl className="flex gap-6 text-sm">
          <div>
            <dt className="text-muted-foreground">{t('summary.days')}</dt>
            <dd className="text-lg font-semibold tabular-nums">{summary.days}</dd>
          </div>
          {finished > 0 && (
            <div>
              <dt className="text-muted-foreground">{t('summary.average')}</dt>
              <dd className="text-lg font-semibold tabular-nums">
                {duration(Math.round(summary.minutes / finished))}
              </dd>
            </div>
          )}
        </dl>
      </div>
      {levels.length > 0 && (
        <span aria-hidden="true" className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
          {levels.map((level) => (
            <span
              key={level}
              className={cn('h-full rounded-full', LEVEL_STYLE[level].fill)}
              style={{ flexGrow: summary.levels[level] }}
            />
          ))}
        </span>
      )}
      <ul
        aria-label={t('summary.label')}
        className="grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-2"
      >
        {levels.map((level) => {
          const { fill, onFill, icon: Icon } = LEVEL_STYLE[level];
          return (
            <li
              key={level}
              className="flex items-center gap-3 rounded-lg border border-border bg-surface px-3 py-2.5"
            >
              <span
                aria-hidden="true"
                className={cn('grid size-9 shrink-0 place-items-center rounded-full', fill, onFill)}
              >
                <Icon className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-xl font-semibold leading-tight tabular-nums">
                  {summary.levels[level]}
                </span>
                <span className="block text-xs text-muted-foreground">{t(`level.${level}`)}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

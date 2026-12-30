import type { AttendanceDayLevel } from '@intime/contracts';
import { CalendarOff, Target, TrendingUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/utils/cn';
import { clockTime, dayRibbon, type RibbonRecord } from '../utils/ribbon';
import { LEVEL_STYLE } from './day-progress';
import { useCompactDuration } from './record-row';

/**
 * One day on a clock (ADR 0033): blocks where the person worked, dashed breaks, a Now line while a record is open
 * and a dotted marker where the target is (or will be) reached. Decoration: the facts under it (`DayFacts`) give the
 * target, when it was reached, the breaks and what is over or still to go in words, and the records list the times.
 */
export function DayRibbon({
  records,
  minutes,
  target,
  level,
}: {
  records: readonly RibbonRecord[];
  minutes: number;
  target: number;
  level: AttendanceDayLevel;
}) {
  const { t } = useTranslation('attendance');
  const r = dayRibbon(records, minutes, target);
  const start = r.startHour * 60;
  const span = (r.endHour - r.startHour) * 60;
  const at = (minute: number) => ((minute - start) / span) * 100;
  const hours = r.endHour - r.startHour;
  const step = hours > 14 ? 3 : 2;
  const labels = Array.from({ length: hours + 1 }, (_, i) => r.startHour + i).filter(
    (h) => (h - r.startHour) % step === 0 || h === r.endHour,
  );
  const nowPct = r.now === null ? null : at(r.now);

  return (
    <div className="space-y-2">
      <div
        aria-hidden="true"
        data-testid="day-ribbon"
        className={cn('relative', nowPct !== null && 'pt-6')}
      >
        <div className="relative h-8 overflow-hidden rounded-lg bg-secondary">
          {Array.from({ length: hours - 1 }, (_, i) => (
            <span
              key={i}
              className="absolute inset-y-0 border-l border-border"
              style={{ left: `${((i + 1) / hours) * 100}%` }}
            />
          ))}
          {r.blocks.map((b, i) => {
            const previous = r.blocks[i - 1];
            return (
              <span key={`${b.from}-${b.to}`}>
                {previous && b.from > previous.to && (
                  <span
                    className="absolute top-1/2 border-t-2 border-dashed border-muted-foreground"
                    style={{
                      left: `${at(previous.to)}%`,
                      width: `${at(b.from) - at(previous.to)}%`,
                    }}
                  />
                )}
                <span
                  className={cn(
                    'absolute inset-y-1 min-w-1 bg-brand',
                    b.open
                      ? 'rounded-l-md bg-linear-to-r from-brand from-60% to-brand/30'
                      : 'rounded-md',
                  )}
                  style={{ left: `${at(b.from)}%`, width: `${at(b.to) - at(b.from)}%` }}
                />
              </span>
            );
          })}
          {r.targetAt !== null && (
            <span
              className={cn(
                'absolute inset-y-0 border-l-2 border-success',
                r.targetProjected ? 'border-dotted' : 'border-solid',
              )}
              style={{ left: `${at(r.targetAt)}%` }}
            />
          )}
        </div>
        {nowPct !== null && r.now !== null && (
          <span
            className="absolute bottom-0 top-0 w-0.5 -translate-x-1/2 bg-foreground"
            style={{ left: `${nowPct}%` }}
          >
            <span
              className={cn(
                'absolute top-0 whitespace-nowrap text-xs font-semibold',
                nowPct > 70 ? 'right-2' : 'left-2',
              )}
            >
              {t('ribbon.now', { time: clockTime(r.now) })}
            </span>
          </span>
        )}
      </div>
      <div
        aria-hidden="true"
        className="relative h-4 text-[0.6875rem] tabular-nums text-muted-foreground"
      >
        {labels.map((h) => (
          <span
            key={h}
            className={cn(
              'absolute top-0',
              h === r.startHour ? 'left-0' : h === r.endHour ? 'right-0' : '-translate-x-1/2',
            )}
            style={h === r.startHour || h === r.endHour ? undefined : { left: `${at(h * 60)}%` }}
          >
            {String(h).padStart(2, '0')}
          </span>
        ))}
      </div>
      <DayFacts
        minutes={minutes}
        target={target}
        level={level}
        breakMinutes={r.breakMinutes}
        targetAt={r.targetAt}
        targetProjected={r.targetProjected}
      />
    </div>
  );
}

/** One figure: a small mark that matches the ribbon, the label and the value. */
function Fact({
  mark,
  label,
  value,
  hint,
  valueClassName,
}: {
  mark: ReactNode;
  label: string;
  value: string;
  hint?: string;
  valueClassName?: string;
}) {
  return (
    // A <div> inside a <dl> may hold only <dt>/<dd>, so the mark sits inside the <dt>, placed on the tile.
    <div className="relative min-w-0 rounded-lg border border-border bg-surface py-2 pl-[2.625rem] pr-3">
      <dt className="text-xs text-muted-foreground">
        <span
          aria-hidden="true"
          className="absolute left-3 top-1/2 grid size-5 -translate-y-1/2 place-items-center"
        >
          {mark}
        </span>
        {label}
      </dt>
      <dd className={cn('text-sm font-semibold tabular-nums', valueClassName)}>
        {value}
        {hint && <span className="ml-1 text-xs font-normal text-muted-foreground">{hint}</span>}
      </dd>
    </div>
  );
}

/**
 * The day in figures under the ribbon: the target, when it was (or will be) reached, the breaks, and what is over or
 * still to go. Each mark repeats the ribbon's own (green target line, dashed break, the level's colour and icon), and
 * every value is written out.
 */
function DayFacts({
  minutes,
  target,
  level,
  breakMinutes,
  targetAt,
  targetProjected,
}: {
  minutes: number;
  target: number;
  level: AttendanceDayLevel;
  breakMinutes: number;
  targetAt: number | null;
  targetProjected: boolean;
}) {
  const { t } = useTranslation('attendance');
  const duration = useCompactDuration();
  const balance = minutes - target;
  const style = LEVEL_STYLE[level];
  const LevelIcon = style.icon;
  const muted = 'size-4 text-muted-foreground';
  return (
    <dl aria-label={t('ribbon.facts')} className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      {target === 0 ? (
        <Fact
          mark={<CalendarOff className={muted} />}
          label={t('ribbon.dayOff')}
          value={duration(minutes)}
          hint={t('ribbon.recorded')}
        />
      ) : (
        <Fact
          mark={<Target className={muted} />}
          label={t('ribbon.target')}
          value={duration(target)}
        />
      )}
      {target > 0 && targetAt !== null && (
        <Fact
          mark={
            <span
              className={cn(
                'h-4 border-l-2 border-success',
                targetProjected ? 'border-dotted' : 'border-solid',
              )}
            />
          }
          label={t(targetProjected ? 'ribbon.reachBy' : 'ribbon.reached')}
          value={clockTime(targetAt)}
          hint={targetProjected ? t('ribbon.keepGoing') : undefined}
        />
      )}
      {breakMinutes > 0 && (
        <Fact
          mark={<span className="w-4 border-t-2 border-dashed border-muted-foreground" />}
          label={t('ribbon.breaks')}
          value={duration(breakMinutes)}
        />
      )}
      {target > 0 && level === 'over' && (
        <Fact
          mark={<TrendingUp className={cn('size-4', LEVEL_STYLE.over.text)} />}
          label={t('ribbon.over')}
          value={t('ribbon.overValue', { duration: duration(balance) })}
          valueClassName={LEVEL_STYLE.over.text}
        />
      )}
      {(level === 'short' || level === 'almost') && target > 0 && (
        <Fact
          mark={<LevelIcon className={cn('size-4', style.text)} />}
          label={t('ribbon.toGo')}
          value={duration(-balance)}
          valueClassName={style.text}
        />
      )}
    </dl>
  );
}

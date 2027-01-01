import type { TimeEntry } from '@intime/contracts';
import { ChevronRight, Play, Square } from 'lucide-react';
import { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SkeletonGroup, SkeletonLines } from '@/components/ui/skeleton';
import { paths } from '@/config/paths';
import { useTapGuard } from '@/hooks/use-tap-guard';
import { useTimer } from '../api/get-timer';
import { useStartTimer } from '../api/start-timer';
import { useStopTimer } from '../api/stop-timer';
import { useRecentTargets } from '../hooks/use-recent-targets';
import { useTimeErrors } from '../hooks/use-time-errors';
import { Elapsed } from './elapsed';

/** "WEB · Website · WEB-12" */
const targetName = ({ project, task }: Pick<TimeEntry, 'project' | 'task'>) =>
  [project.code, project.name, ...(task ? [task.key] : [])].join(' · ');

/**
 * The timer in the working-time panel of the header (docs/adr/0051-fewer-clicks.md): the last projects and tasks start
 * it with one tap, and a running one shows what it runs on, how long, and Stop. Everything else is on My time.
 */
export function QuickTimer({ onLeave }: { onLeave: () => void }) {
  const { t } = useTranslation(['time', 'common']);
  const errors = useTimeErrors();
  const query = useTimer();
  const start = useStartTimer();
  const stop = useStopTimer();
  const busy = useTapGuard(start.isPending || stop.isPending);
  const timer = query.data?.timer;
  const { targets, loading } = useRecentTargets(timer === null);
  const section = useRef<HTMLElement>(null);
  const headingId = useId();
  // The button that was pressed is gone or off afterwards: the focus stays in this part of the panel.
  const keepFocus = { onSettled: () => section.current?.focus({ preventScroll: true }) };

  if (!query.data) {
    return query.isError ? (
      <div className="space-y-3">
        <Alert tone="danger">{errors.apiError(query.error)}</Alert>
        <Button variant="secondary" onClick={() => void query.refetch()}>
          {t('common:retry')}
        </Button>
      </div>
    ) : (
      <SkeletonGroup label={t('loading')}>
        <SkeletonLines lines={2} />
      </SkeletonGroup>
    );
  }

  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-labelledby={headingId}
      className="space-y-3 outline-none"
    >
      {timer ? (
        <>
          <div className="flex items-baseline justify-between gap-3">
            <h3 id={headingId} className="min-w-0 break-words text-sm font-semibold">
              {t('timer.runningOn', { project: targetName(timer) })}
            </h3>
            {timer.startedAt && (
              <Elapsed
                startedAt={timer.startedAt}
                className="shrink-0 text-xl font-semibold tabular-nums"
              />
            )}
          </div>
          {stop.isError && <Alert tone="danger">{errors.apiError(stop.error)}</Alert>}
          <Button
            variant="secondary"
            className="w-full"
            disabled={busy}
            onClick={() => {
              start.reset(); // an old refusal must not come back with the next change
              stop.mutate(undefined, keepFocus);
            }}
          >
            <Square className="size-4 text-primary" aria-hidden="true" />
            {t('timer.stop')}
          </Button>
        </>
      ) : (
        <>
          <h3 id={headingId} className="text-sm font-semibold">
            {t('timer.startTitle')}
          </h3>
          {start.isError && <Alert tone="danger">{errors.apiError(start.error)}</Alert>}
          {loading && targets.length === 0 && (
            <SkeletonGroup label={t('loading')}>
              <SkeletonLines lines={2} />
            </SkeletonGroup>
          )}
          {targets.map((target) => {
            const name = targetName(target);
            return (
              <Button
                key={name}
                variant="secondary"
                className="w-full justify-start py-2 text-left"
                disabled={busy}
                onClick={() => {
                  stop.reset();
                  start.mutate(
                    {
                      projectId: target.project.id,
                      ...(target.task ? { taskId: target.task.id } : {}),
                    },
                    keepFocus,
                  );
                }}
              >
                <Play className="size-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0 break-words">{name}</span>
              </Button>
            );
          })}
          <Link
            to={paths.time.getHref()}
            onClick={onLeave}
            className="menu-item -mx-3 w-auto justify-between font-semibold text-primary"
          >
            {targets.length > 0 ? t('quick.other') : t('quick.choose')}
            <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        </>
      )}
    </section>
  );
}

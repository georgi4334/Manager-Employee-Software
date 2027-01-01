import type { LeaveConflicts } from '@intime/contracts';
import {
  CheckCircle2,
  ChevronDown,
  Flag,
  FolderKanban,
  ListChecks,
  SearchCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { TargetBar } from '@/components/ui/progress';
import { cn } from '@/utils/cn';
import { formatDay, formatDayRange, formatNumber } from '@/utils/format';
import { useLeaveConflicts } from '../api/get-leave-conflicts';
import { useLeaveErrors } from '../hooks/use-leave-errors';

/** One kind of impact: icon, title, how many, and a row per item. Nothing when there are none. */
function ImpactGroup({
  icon: Icon,
  title,
  count,
  children,
}: {
  icon: LucideIcon;
  title: string;
  count: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="min-w-0 rounded-lg border border-border p-3">
      <div className="flex items-center gap-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <h3 className="min-w-0 flex-1 text-sm font-semibold">{title}</h3>
        <span className="min-w-6 rounded-full bg-accent px-2 py-0.5 text-center text-xs font-semibold tabular-nums text-accent-foreground">
          {count}
        </span>
      </div>
      <ul className="mt-2 divide-y divide-border text-sm">{children}</ul>
    </section>
  );
}

/** An item and the day it is due. */
function DueRow({ label, date }: { label: string; date: string }) {
  return (
    <li className="flex items-baseline justify-between gap-3 py-2 last:pb-0">
      <span className="min-w-0 break-words font-medium">{label}</span>
      <span className="shrink-0 tabular-nums text-foreground">{date}</span>
    </li>
  );
}

/** Teammates who are away on the same days: name, dates and whether their request still waits. */
function AwayGroup({ away }: { away: LeaveConflicts['away'] }) {
  const { t, i18n } = useTranslation('leave');
  const language = i18n.resolvedLanguage ?? 'en';
  return (
    <ImpactGroup
      icon={Users}
      title={t('conflicts.away')}
      count={formatNumber(new Set(away.map((a) => a.employeeId)).size, language)}
    >
      {away.map((a) => (
        <li
          key={`${a.employeeId}-${a.startDate}`}
          className="flex flex-wrap items-baseline justify-between gap-x-3 py-2 last:pb-0"
        >
          <span className="min-w-0 break-words font-medium">{`${a.firstName} ${a.lastName}`}</span>
          <span className="tabular-nums">
            {formatDayRange(a.startDate, a.endDate, language)}
            {a.status === 'pending' && ` · ${t('status.pending')}`}
          </span>
        </li>
      ))}
    </ImpactGroup>
  );
}

/** On demand: who else is away, and the projects, milestones and tasks a request collides with. Never blocking. */
export function ConflictsPanel({ requestId, name }: { requestId: string; name: string }) {
  const { t, i18n } = useTranslation('leave');
  const language = i18n.resolvedLanguage ?? 'en';
  const errors = useLeaveErrors();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const query = useLeaveConflicts(requestId, open);
  const data = query.data;
  const none =
    data &&
    data.away.length + data.assignments.length + data.milestones.length + data.tasks.length === 0;

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={t(open ? 'conflicts.hideFor' : 'conflicts.showFor', { name })}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left text-sm font-semibold hover:bg-surface-muted focus-visible:-outline-offset-2"
      >
        <SearchCheck className="size-4 shrink-0 text-accent-foreground" aria-hidden="true" />
        <span className="min-w-0 flex-1">{t(open ? 'conflicts.hide' : 'conflicts.show')}</span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div id={panelId} className="border-t border-border p-3">
          {query.isPending && (
            <p role="status" className="text-sm text-muted-foreground">
              {t('loading')}
            </p>
          )}
          {query.isError && <Alert tone="danger">{errors.apiError(query.error)}</Alert>}
          {none && (
            <p className="flex items-center gap-2 text-sm font-medium">
              <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden="true" />
              {t('conflicts.none')}
            </p>
          )}
          {data && !none && (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] items-start gap-3">
              {data.away.length > 0 && <AwayGroup away={data.away} />}
              {data.assignments.length > 0 && (
                <ImpactGroup
                  icon={FolderKanban}
                  title={t('conflicts.projects')}
                  count={formatNumber(data.assignments.length, language)}
                >
                  {data.assignments.map((a) => (
                    <li key={`${a.projectId}-${a.fromDate}`} className="py-2 last:pb-0">
                      <p className="break-words font-medium">{`${a.code} · ${a.name}`}</p>
                      <TargetBar value={a.allocationPct} target={0} scale={100} thin />
                      <p>{t('conflicts.allocation', { percent: a.allocationPct })}</p>
                    </li>
                  ))}
                </ImpactGroup>
              )}
              {data.milestones.length > 0 && (
                <ImpactGroup
                  icon={Flag}
                  title={t('conflicts.milestones')}
                  count={formatNumber(data.milestones.length, language)}
                >
                  {data.milestones.map((m) => (
                    <DueRow
                      key={m.id}
                      label={`${m.code} · ${m.title}`}
                      date={formatDay(m.dueDate, language)}
                    />
                  ))}
                </ImpactGroup>
              )}
              {data.tasks.length > 0 && (
                <ImpactGroup
                  icon={ListChecks}
                  title={t('conflicts.tasks')}
                  count={formatNumber(data.tasks.length, language)}
                >
                  {data.tasks.map((task) => (
                    <DueRow
                      key={task.id}
                      label={task.key}
                      date={formatDay(task.dueDate, language)}
                    />
                  ))}
                </ImpactGroup>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

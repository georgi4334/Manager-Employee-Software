import { type Analytics, formatDuration, MIN_GROUP_SIZE } from '@intime/contracts';
import { Users, CalendarOff, Timer, ListChecks, Clock, Briefcase, Building2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  Section,
  Stats,
  Stat,
  Bars,
  Suppressed,
  NoData,
} from '@/features/analytics/components/parts';
import { StatCard, Bars as Columns } from '@/features/dashboard/components/ui';
import { useTypeName } from '@/features/leave/utils/names';
import { formatNumber, formatDay } from '@/utils/format';

const REVIEW_PARTS = ['total', 'selfSubmitted', 'managerSubmitted', 'released'] as const;

export function Dashboard({ data, language }: { data: Analytics; language: string }) {
  const { t } = useTranslation('analytics');
  const typeName = useTypeName();
  const num = (value: number) => formatNumber(value, language);
  const hours = (minutes: number) => t('hours', { value: formatDuration(minutes) });
  const percent = (value: number | null) =>
    value === null ? t('none') : formatNumber(value / 100, language, { style: 'percent' });
  const { people, absence, attendance, time, projects, company } = data;

  return (
    <>
      <p className="text-sm text-muted-foreground">
        {t('population', { count: data.population })}
        {data.population < MIN_GROUP_SIZE && ` ${t('smallGroup', { count: MIN_GROUP_SIZE })}`}
      </p>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title={t('summary.people')}
          icon={Users}
          tone="success"
          value={num(people.headcount)}
          note={t('summary.peopleNote', { hires: num(people.hires), leavers: num(people.leavers) })}
        />
        <StatCard
          title={t('summary.absence')}
          icon={CalendarOff}
          tone="warning"
          value={num(absence.days)}
          note={t('summary.absenceNote', { count: absence.pendingRequests })}
        />
        <StatCard
          title={t('summary.hours')}
          icon={Timer}
          tone="primary"
          value={hours(time.loggedMinutes)}
          note={t('summary.hoursNote', { percent: percent(time.billablePercent) })}
          trend={time.weeks.map((w) => w.minutes)}
        />
        <StatCard
          title={t('summary.tasks')}
          icon={ListChecks}
          tone="info"
          value={num(projects.openTasks)}
          note={t('summary.tasksNote', { count: projects.overdueTasks })}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section id="an-people" title={t('people.title')} icon={Users}>
          <Stats>
            <Stat label={t('people.headcount')} value={num(people.headcount)} />
            <Stat label={t('people.hires')} value={num(people.hires)} />
            <Stat label={t('people.leavers')} value={num(people.leavers)} />
          </Stats>
          {people.byDepartment ? (
            <Bars
              title={t('people.byDepartment')}
              bars={people.byDepartment.map((d) => ({
                key: d.id ?? 'none',
                label: d.name ?? t('people.noDepartment'),
                value: d.count,
                text: num(d.count),
              }))}
            />
          ) : (
            <Suppressed title={t('people.byDepartment')} />
          )}
          {people.byEmploymentType ? (
            <Bars
              title={t('people.byEmploymentType')}
              bars={people.byEmploymentType.map((r) => ({
                key: r.type,
                label: t(`employmentType.${r.type}`),
                value: r.count,
                text: num(r.count),
              }))}
            />
          ) : (
            <Suppressed title={t('people.byEmploymentType')} />
          )}
        </Section>

        <Section id="an-absence" title={t('absence.title')} icon={CalendarOff}>
          <Stats>
            <Stat label={t('absence.days')} value={num(absence.days)} />
            <Stat
              label={t('absence.perPerson')}
              value={absence.daysPerPerson === null ? t('none') : num(absence.daysPerPerson)}
            />
            <Stat label={t('absence.pending')} value={num(absence.pendingRequests)} />
          </Stats>
          {absence.byType ? (
            absence.byType.length > 0 ? (
              <Bars
                title={t('absence.byType')}
                bars={absence.byType.map((r) => ({
                  key: r.key ?? r.name ?? 'type',
                  label: typeName(r),
                  value: r.days,
                  text: t('days', { count: r.days, formattedCount: num(r.days) }),
                }))}
              />
            ) : (
              <NoData title={t('absence.byType')} />
            )
          ) : (
            <Suppressed title={t('absence.byType')} />
          )}
        </Section>

        <Section id="an-time" title={t('time.title')} icon={Timer} className="lg:col-span-2">
          <Stats>
            <Stat label={t('time.logged')} value={hours(time.loggedMinutes)} />
            <Stat label={t('time.billable')} value={percent(time.billablePercent)} />
            <Stat label={t('time.approved')} value={percent(time.approvedPercent)} />
          </Stats>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-2">
              <h3 className="text-sm font-medium">{t('time.perWeek')}</h3>
              {time.weeks.length > 0 ? (
                <Columns
                  items={time.weeks.map((w) => ({
                    key: w.weekStart,
                    label: formatDay(w.weekStart, language, { day: 'numeric', month: 'short' }),
                    value: w.minutes,
                    text: hours(w.minutes),
                  }))}
                />
              ) : (
                <p className="text-sm text-muted-foreground">{t('noData')}</p>
              )}
            </div>
            {time.topProjects.length > 0 ? (
              <Bars
                title={t('time.topProjects')}
                bars={time.topProjects.map((p) => ({
                  key: p.id,
                  label: `${p.code} · ${p.name}`,
                  value: p.minutes,
                  text: hours(p.minutes),
                }))}
              />
            ) : (
              <NoData title={t('time.topProjects')} />
            )}
          </div>
        </Section>

        <Section id="an-attendance" title={t('attendance.title')} icon={Clock}>
          <Stats className="sm:grid-cols-2">
            <Stat label={t('attendance.records')} value={num(attendance.records)} />
            <Stat label={t('attendance.worked')} value={hours(attendance.workedMinutes)} />
          </Stats>
          {attendance.byMode ? (
            attendance.byMode.length > 0 ? (
              <Bars
                title={t('attendance.byMode')}
                bars={attendance.byMode.map((r) => ({
                  key: r.mode,
                  label: t(`mode.${r.mode}`),
                  value: r.records,
                  text: num(r.records),
                }))}
              />
            ) : (
              <NoData title={t('attendance.byMode')} />
            )
          ) : (
            <Suppressed title={t('attendance.byMode')} />
          )}
        </Section>

        <Section id="an-projects" title={t('projects.title')} icon={Briefcase}>
          <Stats className="sm:grid-cols-2">
            <Stat label={t('projects.openTasks')} value={num(projects.openTasks)} />
            <Stat label={t('projects.overdueTasks')} value={num(projects.overdueTasks)} />
            <Stat label={t('projects.budgetWarning')} value={num(projects.budgetWarning)} />
            <Stat label={t('projects.budgetOver')} value={num(projects.budgetOver)} />
          </Stats>
          <Bars
            title={t('projects.byStatus')}
            bars={projects.byStatus.map((s) => ({
              key: s.status,
              label: t(`projectStatus.${s.status}`),
              value: s.count,
              text: num(s.count),
            }))}
          />
        </Section>

        {company && (
          <Section
            id="an-company"
            title={t('company.title')}
            icon={Building2}
            className="lg:col-span-2"
          >
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-4">
                <Stats className="sm:grid-cols-2">
                  <Stat label={t('company.goalsOverdue')} value={num(company.goals.overdue)} />
                </Stats>
                <Bars
                  title={t('company.goals')}
                  bars={company.goals.byStatus.map((s) => ({
                    key: s.status,
                    label: t(`goalStatus.${s.status}`),
                    value: s.count,
                    text: num(s.count),
                  }))}
                />
              </div>
              {company.reviews ? (
                <Bars
                  title={t('company.reviews', { name: company.reviews.name })}
                  bars={REVIEW_PARTS.map((key) => ({
                    key,
                    label: t(`company.review.${key}`),
                    value: company.reviews?.[key] ?? 0,
                    text: num(company.reviews?.[key] ?? 0),
                  }))}
                />
              ) : (
                <NoData title={t('company.reviewsNone')} />
              )}
            </div>
          </Section>
        )}
      </div>
    </>
  );
}

import { TEAM_DAY_STATES, type TeamDayCounts, type TeamWeekPerson } from '@intime/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmployeeAvatar } from '@/components/ui/employee-avatar';
import { Segment, Segments } from '@/components/ui/segments';
import { formatDay, formatNumber } from '@/utils/format';
import { PlacePill } from './place-pill';

/** One day at a time, for phones: pick a day, then one line per person. */
export function TeamWeekDay({
  label,
  days,
  today,
  people,
  counts,
}: {
  label: string;
  days: string[];
  today: string;
  people: TeamWeekPerson[];
  counts: TeamDayCounts[];
}) {
  const { t, i18n } = useTranslation('attendance');
  const language = i18n.resolvedLanguage ?? 'en';
  const [picked, setPicked] = useState(today);
  // another week has other days
  const index = Math.max(0, days.indexOf(picked));
  const date = days[index]!;
  const count = counts[index];

  return (
    <div className="space-y-3 rounded-xl glass p-4">
      <Segments legend={t('week.pickDay')}>
        {days.map((day) => (
          <Segment
            key={day}
            name="team-day"
            value={day}
            checked={day === date}
            onChange={() => setPicked(day)}
            aria-label={formatDay(day, language, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          >
            <span className="leading-tight">
              <span className="block text-xs">
                {formatDay(day, language, { weekday: 'short' })}
              </span>
              <span className="block tabular-nums">
                {formatDay(day, language, { day: 'numeric' })}
              </span>
            </span>
          </Segment>
        ))}
      </Segments>
      {count && (
        <ul aria-label={t('week.counts')} className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
          {TEAM_DAY_STATES.filter((state) => count[state] > 0).map((state) => (
            <li key={state} className="text-muted-foreground">
              <span className="font-semibold tabular-nums text-foreground">
                {formatNumber(count[state], language)}
              </span>{' '}
              {t(`week.state.${state}`)}
            </li>
          ))}
        </ul>
      )}
      <ul aria-label={label} className="divide-y divide-border border-t border-border">
        {people.map(({ employee, days: plan }) => {
          const day = plan[index];
          return (
            <li key={employee.id} className="flex min-h-14 items-center gap-3 py-2">
              <EmployeeAvatar
                firstName={employee.firstName}
                lastName={employee.lastName}
                className="size-9 text-xs"
              />
              <span className="min-w-0 flex-1 break-words font-medium">
                {employee.firstName} {employee.lastName}
              </span>
              {day && <PlacePill state={day.state} half={day.half} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

import type { TeamDayCounts, TeamWeekPerson } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { EmployeeAvatar } from '@/components/ui/employee-avatar';
import { cn } from '@/utils/cn';
import { formatDay, formatNumber } from '@/utils/format';
import { PlacePill } from './place-pill';

/** People by days, for screens with room for a whole week. */
export function TeamWeekTable({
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
  const now = (date: string) => date === today && 'bg-accent/40';
  return (
    <div className="overflow-hidden rounded-xl glass">
      <table className="w-full table-fixed text-sm">
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className="w-1/4 p-3 text-left font-medium">
              {t('week.person')}
            </th>
            {days.map((date) => (
              <th
                key={date}
                scope="col"
                aria-current={date === today ? 'date' : undefined}
                className={cn('px-1 py-3 text-center font-medium', now(date))}
              >
                {formatDay(date, language, { weekday: 'short', day: 'numeric' })}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {people.map(({ employee, days: plan }) => (
            <tr key={employee.id}>
              <th scope="row" className="p-3 text-left font-medium">
                <span className="flex items-center gap-2">
                  <EmployeeAvatar
                    firstName={employee.firstName}
                    lastName={employee.lastName}
                    className="size-8 text-xs max-xl:hidden"
                  />
                  <span className="min-w-0 break-words">
                    {employee.firstName} {employee.lastName}
                  </span>
                </span>
              </th>
              {plan.map((day) => (
                <td key={day.date} className={cn('px-1 py-2 text-center', now(day.date))}>
                  <PlacePill
                    state={day.state}
                    half={day.half}
                    iconClass={cn('max-xl:hidden', days.length > 5 && 'hidden')}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-border text-muted-foreground">
            <th scope="row" className="p-3 text-left font-medium">
              {t('week.inOffice')}
            </th>
            {counts.map((count) => (
              <td
                key={count.date}
                className={cn('px-1 py-3 text-center font-semibold tabular-nums', now(count.date))}
              >
                {formatNumber(count.office, language)}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

import { formatDuration } from '@intime/contracts';
import { Clock } from 'lucide-react';
import { paths } from '@/config/paths';
import { useAttendanceStatus } from '@/features/attendance/api/get-attendance-status';
import { liveMinutes } from '@/features/attendance/utils/live';
import { Pill } from '@/features/dashboard/components/ui';
import { useViewedAt } from '@/hooks/use-viewed-at';
import { useLang, Card, State } from './widget-parts';

export function AttendanceCard() {
  const { t } = useLang();
  const query = useAttendanceStatus();
  const status = query.data;
  // counts the open record up to when the dashboard is looked at, like Attendance › Today
  const viewedAt = useViewedAt();
  return (
    <Card id="attendance" icon={Clock} to={paths.attendance.getHref()}>
      <State query={query}>
        {status && (
          <div className="space-y-2">
            <Pill tone={status.open ? 'accent' : 'muted'}>
              {status.open
                ? t('widgets.attendance.in', { time: status.open.startTime })
                : t('widgets.attendance.out')}
            </Pill>
            <p className="text-sm">
              {t('widgets.attendance.today', {
                duration: formatDuration(liveMinutes(status, viewedAt)),
              })}
            </p>
          </div>
        )}
      </State>
    </Card>
  );
}

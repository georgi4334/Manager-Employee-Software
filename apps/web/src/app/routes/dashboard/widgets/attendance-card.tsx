import { formatDuration } from '@intime/contracts';
import { Clock } from 'lucide-react';
import { paths } from '@/config/paths';
import { useAttendanceStatus } from '@/features/attendance/api/get-attendance-status';
import { liveMinutes } from '@/features/attendance/utils/live';
import { Pill } from '@/features/dashboard/components/ui';
import { useMinute } from '@/hooks/use-minute';
import { useLang, Card, State } from './widget-parts';

export function AttendanceCard() {
  const { t } = useLang();
  const query = useAttendanceStatus();
  const status = query.data;
  // counts the open record up like the header and Attendance › Today
  const now = useMinute(status?.open?.checkInAt);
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
                duration: formatDuration(liveMinutes(status, now)),
              })}
            </p>
          </div>
        )}
      </State>
    </Card>
  );
}

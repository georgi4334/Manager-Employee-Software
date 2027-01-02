import { todayIn } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useVisibleSections } from '@/app/navigation/sections';
import { TabList, TabPanel } from '@/components/ui/tabs';
import { paths } from '@/config/paths';
import { HistoryTab } from '@/features/attendance/components/history-tab';
import { TeamTab } from '@/features/attendance/components/team-tab';
import { TodayTab } from '@/features/attendance/components/today-tab';
import { WhoIsInTab } from '@/features/attendance/components/who-is-in-tab';
import { useTimeZone } from '@/hooks/use-today';

type Tab = 'today' | 'week' | 'history' | 'team';

export default function AttendancePage() {
  const { t } = useTranslation('attendance');
  const [params, setParams] = useSearchParams();
  const tabs: Tab[] = useVisibleSections(paths.attendance.path);
  const requested = params.get('tab');
  const tab: Tab | undefined = tabs.find((candidate) => candidate === requested) ?? tabs[0];
  const zone = useTimeZone();
  const today = todayIn(zone);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      {tabs.length > 1 && (
        <TabList
          label={t('tabs.label')}
          idPrefix="attendance"
          tabs={tabs.map((name) => ({ name, label: t(`tabs.${name}`) }))}
          value={tab ?? ''}
          onChange={(name) => setParams(name === tabs[0] ? {} : { tab: name }, { replace: true })}
        />
      )}
      <TabPanel value={tab ?? ''} idPrefix="attendance">
        {tab === 'today' && <TodayTab />}
        {tab === 'week' && <WhoIsInTab today={today} />}
        {tab === 'history' && <HistoryTab today={today} />}
        {tab === 'team' && <TeamTab today={today} />}
      </TabPanel>
    </div>
  );
}

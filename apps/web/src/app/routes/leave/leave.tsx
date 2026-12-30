import { todayIn, yearOf } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useVisibleSections } from '@/app/navigation/sections';
import { TabList, TabPanel } from '@/components/ui/tabs';
import { paths } from '@/config/paths';
import { ApprovalsTab } from '@/features/leave/components/approvals-tab';
import { MyLeaveTab } from '@/features/leave/components/my-leave-tab';
import { SettingsTab } from '@/features/leave/components/settings-tab';
import { TeamTab } from '@/features/leave/components/team-tab';
import { useTimeZone } from '@/hooks/use-today';

type Tab = 'my' | 'approvals' | 'team' | 'settings';

export default function LeavePage() {
  const { t } = useTranslation('leave');
  const [params, setParams] = useSearchParams();
  const tabs: Tab[] = useVisibleSections(paths.leave.path);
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
          idPrefix="leave"
          tabs={tabs.map((name) => ({ name, label: t(`tabs.${name}`) }))}
          value={tab ?? ''}
          onChange={(name) => setParams(name === tabs[0] ? {} : { tab: name }, { replace: true })}
        />
      )}
      <TabPanel value={tab ?? ''} idPrefix="leave">
        {tab === 'my' && <MyLeaveTab currentYear={yearOf(today)} />}
        {tab === 'approvals' && <ApprovalsTab />}
        {tab === 'team' && <TeamTab today={today} />}
        {tab === 'settings' && <SettingsTab currentYear={yearOf(today)} />}
      </TabPanel>
    </div>
  );
}

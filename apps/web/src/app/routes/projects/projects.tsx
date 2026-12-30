import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useVisibleSections } from '@/app/navigation/sections';
import { TabList, TabPanel } from '@/components/ui/tabs';
import { paths } from '@/config/paths';
import { ClientsTab } from '@/features/projects/components/clients-tab';
import { ProjectsList } from '@/features/projects/components/projects-list';
import { useToday } from '@/hooks/use-today';

type Tab = 'projects' | 'clients';

export default function ProjectsPage() {
  const { t } = useTranslation('projects');
  const today = useToday();
  const [params, setParams] = useSearchParams();
  const tabs: Tab[] = useVisibleSections(paths.projects.list.path);
  const requested = params.get('tab');
  const tab: Tab = tabs.find((candidate) => candidate === requested) ?? 'projects';

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      {tabs.length > 1 && (
        <TabList
          label={t('tabs.label')}
          idPrefix="projects"
          tabs={tabs.map((name) => ({ name, label: t(`tabs.${name}`) }))}
          value={tab ?? ''}
          onChange={(name) =>
            setParams(name === 'projects' ? {} : { tab: name }, { replace: true })
          }
        />
      )}
      <TabPanel value={tab ?? ''} idPrefix="projects">
        {tab === 'projects' ? <ProjectsList today={today} /> : <ClientsTab />}
      </TabPanel>
    </div>
  );
}

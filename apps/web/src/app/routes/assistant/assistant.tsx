import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useVisibleSections } from '@/app/navigation/sections';
import { Alert } from '@/components/ui/alert';
import { TabList, TabContent } from '@/components/ui/tabs';
import { paths } from '@/config/paths';
import { useAiStatus } from '@/features/assistant/api/get-ai-status';
import { ChatTab } from '@/features/assistant/components/chat-tab';
import { SettingsTab } from '@/features/assistant/components/settings-tab';
import { useMessages } from '@/hooks/use-messages';

type Tab = 'chat' | 'settings';

export default function AssistantPage() {
  const { t } = useTranslation('assistant');
  const messages = useMessages();
  const [params, setParams] = useSearchParams();
  const status = useAiStatus();
  const TABS: Tab[] = useVisibleSections(paths.assistant.path);
  const tab: Tab = TABS.find((x) => x === params.get('tab')) ?? 'chat';
  const select = (next: Tab) => {
    const p = new URLSearchParams(params);
    if (next === 'chat') p.delete('tab');
    else p.set('tab', next);
    setParams(p, { replace: true });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <p className="text-sm text-muted-foreground">{t('intro')}</p>
      <TabList
        mode="toggle"
        label={t('tabs.label')}
        tabs={TABS.map((name) => ({ name, label: t(`tabs.${name}`) }))}
        value={tab}
        onChange={(name) => select(name as Tab)}
      />
      <TabContent value={tab}>
        {status.isPending && (
          <p role="status" className="text-sm text-muted-foreground">
            {t('loading')}
          </p>
        )}
        {status.isError && <Alert tone="danger">{messages.apiError(status.error)}</Alert>}
        {status.data &&
          (tab === 'chat' ? (
            <ChatTab status={status.data} onOpenSettings={() => select('settings')} />
          ) : (
            <SettingsTab status={status.data} />
          ))}
      </TabContent>
    </div>
  );
}

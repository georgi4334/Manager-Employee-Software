import { Sparkles } from 'lucide-react';
import { paths } from '@/config/paths';
import { useAiStatus } from '@/features/assistant/api/get-ai-status';
import { WidgetCard, Muted } from '@/features/dashboard/components/ui';
import { useLang, State } from './widget-parts';

export function AssistantCard() {
  const { t } = useLang();
  const query = useAiStatus();
  return (
    <WidgetCard
      title={t('widgets.assistant.title')}
      icon={Sparkles}
      to={paths.assistant.getHref()}
      linkText={t('widgets.assistant.open')}
    >
      <State query={query}>
        <Muted>{t(query.data?.enabled ? 'widgets.assistant.on' : 'widgets.assistant.off')}</Muted>
      </State>
    </WidgetCard>
  );
}

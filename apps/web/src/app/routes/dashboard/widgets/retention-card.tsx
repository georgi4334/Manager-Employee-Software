import { Archive } from 'lucide-react';
import { paths } from '@/config/paths';
import { Pill, Muted } from '@/features/dashboard/components/ui';
import { useRetention } from '@/features/retention/api/get-retention';
import { useLang, Card, State } from './widget-parts';

export function RetentionCard() {
  const { t } = useLang();
  const query = useRetention();
  const due = query.data?.candidates.filter((c) => c.due).length ?? 0;
  return (
    <Card id="retention" icon={Archive} to={paths.retention.getHref()}>
      <State query={query}>
        <div className="space-y-2">
          <Pill tone={query.data?.policy.enabled ? 'accent' : 'muted'}>
            {t(query.data?.policy.enabled ? 'widgets.retention.on' : 'widgets.retention.off')}
          </Pill>
          <Muted>{t('widgets.retention.due', { count: due })}</Muted>
        </div>
      </State>
    </Card>
  );
}

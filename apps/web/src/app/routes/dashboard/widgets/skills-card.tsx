import { Award } from 'lucide-react';
import { useOwnEmployee } from '@/api/employees/get-own-employee';
import { paths } from '@/config/paths';
import { Muted } from '@/features/dashboard/components/ui';
import { usePerson } from '@/features/skills/api/get-person';
import { formatNumber } from '@/utils/format';
import { useLang, Card, State } from './widget-parts';

export function SkillsCard() {
  const { t, language } = useLang();
  const own = useOwnEmployee();
  const query = usePerson(own.data?.id ?? '', Boolean(own.data));
  const ratings = query.data?.ratings ?? [];
  const average = ratings.length ? ratings.reduce((s, r) => s + r.level, 0) / ratings.length : 0;
  return (
    <Card id="skills" icon={Award} to={paths.skills.getHref()}>
      <State query={own.data ? query : own}>
        {ratings.length ? (
          <div className="space-y-1">
            <p className="text-2xl font-semibold">{ratings.length}</p>
            <Muted>
              {t('widgets.skills.summary', {
                count: ratings.length,
                level: formatNumber(average, language, { maximumFractionDigits: 1 }),
              })}
            </Muted>
          </div>
        ) : (
          <Muted>{t('widgets.skills.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}

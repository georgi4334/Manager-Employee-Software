import { MessageSquareText } from 'lucide-react';
import { paths } from '@/config/paths';
import { Rows, Row, Pill, Muted } from '@/features/dashboard/components/ui';
import { useFeedback } from '@/features/feedback/api/get-feedback';
import { formatDay } from '@/utils/format';
import { useLang, Card, State } from './widget-parts';

export function FeedbackCard() {
  const { t, language } = useLang();
  const query = useFeedback({ box: 'received', employeeId: '', page: 1 });
  return (
    <Card id="feedback" icon={MessageSquareText} to={paths.feedback.getHref()}>
      <State query={query}>
        {query.data?.items.length ? (
          <Rows>
            {query.data.items.slice(0, 3).map((f) => (
              <Row
                key={f.id}
                title={`${f.from.firstName} ${f.from.lastName}`}
                detail={formatDay(f.createdAt.slice(0, 10), language)}
                aside={
                  <Pill tone={f.kind === 'praise' ? 'accent' : 'muted'}>
                    {t(`feedbackKind.${f.kind}`)}
                  </Pill>
                }
              />
            ))}
          </Rows>
        ) : (
          <Muted>{t('widgets.feedback.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}

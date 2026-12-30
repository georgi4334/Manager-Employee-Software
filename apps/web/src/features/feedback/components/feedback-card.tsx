import type { FeedbackBox, FeedbackItem } from '@intime/contracts';
import { Flag, ShieldCheck, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { initials } from '@/components/ui/tiles';
import { cn } from '@/utils/cn';
import { formatDate } from '@/utils/format';
import { useKeepFeedback } from '../api/keep-feedback';
import { useReportFeedback } from '../api/report-feedback';
import { useFeedbackErrors } from '../hooks/use-feedback-errors';
import { KIND_STYLE, VISIBILITY_ICON } from '../utils/kinds';

/** One piece of feedback: the other person, the words, and under a thin line who may read it and what can be done. */
export function FeedbackCard({
  item,
  box,
  onRemove,
}: {
  item: FeedbackItem;
  box: FeedbackBox;
  /** Asks before removing; the page owns the question, as the card disappears with its feedback. */
  onRemove: () => void;
}) {
  const { t, i18n } = useTranslation('feedback');
  const language = i18n.resolvedLanguage ?? 'en';
  const errors = useFeedbackErrors();
  const report = useReportFeedback();
  const keep = useKeepFeedback();
  const error = report.error ?? keep.error;
  const other = box === 'given' ? item.to : item.from;
  const kind = KIND_STYLE[item.kind];
  const KindIcon = kind.icon;
  const VisibilityIcon = VISIBILITY_ICON[item.visibility];

  return (
    <li className="space-y-3 rounded-xl glass p-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={cn(
            'grid size-11 shrink-0 place-items-center rounded-xl text-sm font-semibold',
            kind.tile,
          )}
        >
          {initials(other.firstName, other.lastName)}
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="break-words text-base font-semibold leading-snug">
            {t('card.fromTo', {
              from: `${item.from.firstName} ${item.from.lastName}`,
              to: `${item.to.firstName} ${item.to.lastName}`,
            })}
          </p>
          <p className="text-sm">{formatDate(item.createdAt, language, { dateStyle: 'medium' })}</p>
        </div>
        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
            kind.pill,
          )}
        >
          <KindIcon className="size-3.5 shrink-0" aria-hidden="true" />
          {t(`kind.${item.kind}`)}
        </span>
      </div>

      <p className="whitespace-pre-line break-words">{item.body}</p>

      {error && <Alert tone="danger">{errors.apiError(error)}</Alert>}
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 border-t border-border pt-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
          <span className="flex items-center gap-1.5">
            <VisibilityIcon className="size-4 shrink-0" aria-hidden="true" />
            {t(`visibility.${item.visibility}`)}
          </span>
          {item.report === 'open' && (
            <span className="flex items-center gap-1.5 font-semibold text-warning">
              <Flag className="size-4 shrink-0" aria-hidden="true" />
              {t('card.reported')}
            </span>
          )}
          {item.report === 'kept' && (
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
              {t('card.kept')}
            </span>
          )}
        </div>
        {(item.canReport || item.canKeep || item.canRemove) && (
          <div className="ml-auto flex flex-wrap justify-end gap-2">
            {item.canReport && (
              <Button
                variant="secondary"
                disabled={report.isPending}
                onClick={() => report.mutate(item.id)}
              >
                <Flag className="size-4" aria-hidden="true" />
                {t('card.report')}
              </Button>
            )}
            {item.canRemove && (
              <Button variant="secondary" aria-haspopup="dialog" onClick={onRemove}>
                <Trash2 className="size-4" aria-hidden="true" />
                {t('card.remove')}
              </Button>
            )}
            {item.canKeep && (
              <Button disabled={keep.isPending} onClick={() => keep.mutate(item.id)}>
                <ShieldCheck className="size-4" aria-hidden="true" />
                {t('card.keep')}
              </Button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

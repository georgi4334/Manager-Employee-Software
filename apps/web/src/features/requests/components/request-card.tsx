import type { RequestBox, RequestItem } from '@intime/contracts';
import { Check, CheckCheck, MessageSquareReply } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { initials, Tile } from '@/components/ui/tiles';
import { formatDate } from '@/utils/format';
import { useFinishRequest } from '../api/finish-request';
import { useWithdrawRequest } from '../api/withdraw-request';
import { useKindName } from '../hooks/use-kind-name';
import { useRequestErrors } from '../hooks/use-request-errors';
import { KIND_ICON } from '../utils/kinds';
import type { Decision } from './decide-dialog';
import { StatusPill } from './status-pill';

/**
 * One request. In "My requests" the kind leads and who has it; in "To handle" the person who asked. The buttons are
 * the ones the server allows.
 */
export function RequestCard({
  item,
  box,
  onDecide,
  onSaid,
  onFailed,
}: {
  item: RequestItem;
  box: RequestBox;
  /** Asks for the answer; the page owns the dialog, as the card disappears with a declined request. */
  onDecide: (decision: Decision) => void;
  onSaid: (text: string) => void;
  /** The page says it: a request somebody else marked as done leaves the list. */
  onFailed: (text: string) => void;
}) {
  const { t, i18n } = useTranslation('requests');
  const language = i18n.resolvedLanguage ?? 'en';
  const kindName = useKindName();
  const errors = useRequestErrors();
  const withdraw = useWithdrawRequest();
  const finish = useFinishRequest();
  const Icon = KIND_ICON[item.kind.key ?? 'own'];
  const kind = kindName(item.kind);
  const person = `${item.employee.firstName} ${item.employee.lastName}`;
  const handler = item.handler ? `${item.handler.firstName} ${item.handler.lastName}` : t('hr');
  const toHandle = box === 'handle';
  const what = { name: person, kind };

  return (
    <li className="space-y-3 rounded-xl glass p-4">
      <div className="flex items-start gap-3">
        <Tile>
          {toHandle ? (
            initials(item.employee.firstName, item.employee.lastName)
          ) : (
            <Icon className="size-5" />
          )}
        </Tile>
        <div className="min-w-0 flex-1">
          <p className="break-words font-semibold leading-snug">{toHandle ? person : kind}</p>
          <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
            {toHandle && <span className="min-w-0 break-words">{kind}</span>}
            <span>{formatDate(item.createdAt, language, { dateStyle: 'medium' })}</span>
            {(item.status === 'waiting' || item.status === 'approved') && !toHandle && (
              <span className="min-w-0 break-words">{t('card.with', { name: handler })}</span>
            )}
          </p>
        </div>
        <StatusPill status={item.status} />
      </div>

      <p className="whitespace-pre-line break-words">{item.body}</p>

      {item.answer && (
        <p className="flex items-start gap-2 text-sm">
          <MessageSquareReply
            className="mt-0.5 size-4 shrink-0 text-accent-foreground"
            aria-hidden="true"
          />
          <span className="min-w-0 whitespace-pre-line break-words">
            <span className="font-semibold">
              {item.decidedBy && !toHandle
                ? t('card.answerFrom', {
                    name: `${item.decidedBy.firstName} ${item.decidedBy.lastName}`,
                  })
                : t('card.answer')}
            </span>{' '}
            {item.answer}
          </span>
        </p>
      )}

      {withdraw.error && <Alert tone="danger">{errors.apiError(withdraw.error)}</Alert>}

      {item.canWithdraw && !toHandle && (
        <div className="flex justify-end">
          <Button
            variant="secondary"
            aria-label={t('card.withdrawOf', { kind })}
            disabled={withdraw.isPending}
            onClick={() =>
              withdraw.mutate(item.id, { onSuccess: () => onSaid(t('said.withdrawn')) })
            }
          >
            {t('card.withdraw')}
          </Button>
        </div>
      )}
      {item.canDecide && (
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            aria-haspopup="dialog"
            aria-label={t('card.declineOf', what)}
            onClick={() => onDecide('declined')}
          >
            {t('card.decline')}
          </Button>
          <Button
            aria-haspopup="dialog"
            aria-label={t('card.approveOf', what)}
            onClick={() => onDecide('approved')}
          >
            <Check className="size-4" aria-hidden="true" />
            {t('card.approve')}
          </Button>
        </div>
      )}
      {item.canFinish && (
        <div className="flex justify-end">
          <Button
            aria-label={t('card.finishOf', what)}
            disabled={finish.isPending}
            onClick={() =>
              // the promise: callbacks of `mutate` are dropped once the card is gone
              void finish.mutateAsync(item.id).then(
                () => onSaid(t('said.done', { name: person })),
                (error: unknown) => onFailed(errors.apiError(error)),
              )
            }
          >
            <CheckCheck className="size-4" aria-hidden="true" />
            {t('card.finish')}
          </Button>
        </div>
      )}
    </li>
  );
}

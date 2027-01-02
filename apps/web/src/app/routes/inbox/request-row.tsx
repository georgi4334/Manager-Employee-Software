import type { RequestItem } from '@intime/contracts';
import { Check, CheckCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { InboxItem } from '@/app/inbox/use-inbox';
import { Button } from '@/components/ui/button';
import { initials } from '@/components/ui/tiles';
import { useDecideRequest } from '@/features/requests/api/decide-request';
import { useFinishRequest } from '@/features/requests/api/finish-request';
import { useKindName } from '@/features/requests/hooks/use-kind-name';
import { useRequestErrors } from '@/features/requests/hooks/use-request-errors';
import { nameOf } from './kinds';
import { Age, Shell } from './row';

/**
 * A request to decide (declining asks for the answer) or, once approved, to mark as done. The page owns the dialog and
 * says what went wrong: when somebody else was faster, this row leaves the list together with the refusal.
 */
export function RequestRow({
  item,
  onDone,
  onFailed,
  onDecline,
}: {
  item: Extract<InboxItem, { kind: 'request' }>;
  onDone: (text: string) => void;
  onFailed: (text: string) => void;
  onDecline: (request: RequestItem) => void;
}) {
  const { t } = useTranslation('inbox');
  const errors = useRequestErrors();
  const kindName = useKindName();
  const decide = useDecideRequest();
  const finish = useFinishRequest();
  const { request } = item;
  const name = nameOf(request.employee);
  // The promise, not the callbacks of `mutate`: those are dropped once the row is gone.
  const tell = (step: Promise<unknown>, text: string) =>
    void step.then(
      () => onDone(text),
      (error: unknown) => onFailed(errors.apiError(error)),
    );
  return (
    <Shell
      who={initials(request.employee.firstName, request.employee.lastName)}
      title={t('request.title', { name, kind: kindName(request.kind) })}
      meta={<span className="line-clamp-2">{request.body}</span>}
      age={<Age since={request.createdAt} />}
      actions={
        request.canDecide ? (
          <>
            <Button
              disabled={decide.isPending}
              aria-label={t('request.approve', { name })}
              onClick={() =>
                tell(
                  decide.mutateAsync({ id: request.id, body: { decision: 'approved' } }),
                  t('done.approved', { name }),
                )
              }
            >
              <Check className="size-4" aria-hidden="true" />
              {t('approve')}
            </Button>
            <Button
              variant="secondary"
              aria-haspopup="dialog"
              disabled={decide.isPending}
              aria-label={t('request.declineOf', { name })}
              onClick={() => onDecline(request)}
            >
              {t('request.decline')}
            </Button>
          </>
        ) : (
          <Button
            disabled={finish.isPending}
            aria-label={t('request.finishOf', { name })}
            onClick={() => tell(finish.mutateAsync(request.id), t('done.finished', { name }))}
          >
            <CheckCheck className="size-4" aria-hidden="true" />
            {t('request.finish')}
          </Button>
        )
      }
    />
  );
}

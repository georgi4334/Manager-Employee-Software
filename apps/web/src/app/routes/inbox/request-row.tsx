import { Check, CheckCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { InboxItem } from '@/app/inbox/use-inbox';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { initials } from '@/components/ui/tiles';
import { useDecideRequest } from '@/features/requests/api/decide-request';
import { useFinishRequest } from '@/features/requests/api/finish-request';
import { DecideDialog } from '@/features/requests/components/decide-dialog';
import { useKindName } from '@/features/requests/hooks/use-kind-name';
import { useRequestErrors } from '@/features/requests/hooks/use-request-errors';
import { nameOf } from './kinds';
import { Age, Shell } from './row';

/** A request to decide (declining asks for the answer) or, once approved, to mark as done. */
export function RequestRow({
  item,
  onDone,
}: {
  item: Extract<InboxItem, { kind: 'request' }>;
  onDone: (text: string) => void;
}) {
  const { t } = useTranslation('inbox');
  const errors = useRequestErrors();
  const kindName = useKindName();
  const decide = useDecideRequest();
  const finish = useFinishRequest();
  const [declining, setDeclining] = useState(false);
  const { request } = item;
  const name = nameOf(request.employee);
  const error = decide.error ?? finish.error;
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
                decide.mutate(
                  { id: request.id, body: { decision: 'approved' } },
                  { onSuccess: () => onDone(t('done.approved', { name })) },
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
              onClick={() => setDeclining(true)}
            >
              {t('request.decline')}
            </Button>
            <DecideDialog
              open={declining}
              deciding={{ request, decision: 'declined' }}
              onClose={() => setDeclining(false)}
              onDecided={(text) => {
                setDeclining(false);
                onDone(text);
              }}
            />
          </>
        ) : (
          <Button
            disabled={finish.isPending}
            aria-label={t('request.finishOf', { name })}
            onClick={() =>
              finish.mutate(request.id, {
                onSuccess: () => onDone(t('done.finished', { name })),
              })
            }
          >
            <CheckCheck className="size-4" aria-hidden="true" />
            {t('request.finish')}
          </Button>
        )
      }
      error={error && <Alert tone="danger">{errors.apiError(error)}</Alert>}
    />
  );
}

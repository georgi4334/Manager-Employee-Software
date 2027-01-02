import type { RequestKind } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Tile } from '@/components/ui/tiles';
import { cn } from '@/utils/cn';
import { useUpdateRequestKind } from '../api/update-request-kind';
import { useKindName } from '../hooks/use-kind-name';
import { useRequestErrors } from '../hooks/use-request-errors';
import { kindValues, toUpdateKind } from '../utils/forms';
import { KIND_ICON } from '../utils/kinds';

/** A kind of request: the row opens it, the button at its end switches it off or on. */
export function KindRow({
  kind,
  onEdit,
  onSaid,
}: {
  kind: RequestKind;
  onEdit: () => void;
  onSaid: (text: string) => void;
}) {
  const { t } = useTranslation('requests');
  const errors = useRequestErrors();
  const update = useUpdateRequestKind();
  const name = useKindName()(kind);
  const Icon = KIND_ICON[kind.key ?? 'own'];
  const { isActive, handlerEmployee } = kind;
  const handler = handlerEmployee
    ? `${handlerEmployee.firstName} ${handlerEmployee.lastName}`
    : t(`handler.${kind.handler}`);
  return (
    <li className="space-y-2 p-3">
      <div className="relative flex items-center gap-3 rounded-lg hover:bg-surface-muted">
        <Tile>
          <Icon className="size-5" />
        </Tile>
        <div className="min-w-0 flex-1">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={t('kinds.edit', { name })}
            onClick={onEdit}
            className={cn(
              'block max-w-full break-words text-left font-semibold leading-snug after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-ring',
              !isActive && 'text-muted-foreground',
            )}
          >
            {name}
          </button>
          <p className="break-words text-sm text-muted-foreground">
            {t('kinds.goesTo', { name: handler })}
          </p>
        </div>
        <Button
          variant="secondary"
          // above the row, which is one button itself
          className="relative shrink-0"
          aria-label={t(isActive ? 'kinds.switchOffOf' : 'kinds.switchOnOf', { name })}
          disabled={update.isPending}
          onClick={() =>
            update.mutate(
              { id: kind.id, body: toUpdateKind(kindValues(kind), !isActive) },
              {
                onSuccess: () =>
                  onSaid(t(isActive ? 'said.switchedOff' : 'said.switchedOn', { name })),
              },
            )
          }
        >
          {t(isActive ? 'kinds.switchOff' : 'kinds.switchOn')}
        </Button>
      </div>
      {update.isError && <Alert tone="danger">{errors.apiError(update.error)}</Alert>}
    </li>
  );
}

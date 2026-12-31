import { LogOut } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { cn } from '@/utils/cn';
import { useSetAutoCheckout } from '../api/set-auto-checkout';
import { useAttendanceErrors } from '../hooks/use-attendance-errors';

/** On the server: the record ends exactly when the 8 hours are done, also with InTime closed. */
export function AutoCheckoutSwitch({ time, on }: { time: string; on: boolean }) {
  const { t } = useTranslation('attendance');
  const errors = useAttendanceErrors();
  const mutation = useSetAutoCheckout();
  const hintId = useId();
  return (
    <div className="space-y-2 border-t border-border pt-3">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-describedby={hintId}
        disabled={mutation.isPending}
        onClick={() => mutation.mutate(!on)}
        className="flex min-h-11 w-full items-center gap-3 rounded-lg text-left disabled:opacity-60"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-sm font-medium">
            <LogOut className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            {t('endOfDay.auto', { time })}
          </span>
          <span id={hintId} className="block pl-6 text-xs text-muted-foreground">
            {on ? t('endOfDay.autoOn', { time }) : t('endOfDay.autoHint')}
          </span>
        </span>
        <span
          aria-hidden="true"
          className={cn(
            'relative h-7 w-12 shrink-0 rounded-full border transition-colors',
            on ? 'border-primary bg-primary' : 'border-muted-foreground/60 bg-surface-muted',
          )}
        >
          <span
            className={cn(
              'absolute left-0.5 top-0.5 size-5 rounded-full shadow-card transition-transform',
              on ? 'translate-x-5 bg-primary-foreground' : 'bg-muted-foreground',
            )}
          />
        </span>
      </button>
      {mutation.isError && <Alert tone="danger">{errors.apiError(mutation.error)}</Alert>}
    </div>
  );
}

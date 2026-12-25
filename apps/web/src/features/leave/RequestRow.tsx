import type { LeaveRequest } from '@intime/contracts';
import {
  Ban,
  CheckCircle2,
  Clock,
  MessageSquareReply,
  MessageSquareText,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { COLOR_DOT } from './colors';
import { ConflictsPanel } from './ConflictsPanel';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { cn } from '@/shared/lib/cn';
import { formatDay, formatNumber } from '@/shared/lib/format';
import { useDecideRequest } from './hooks';
import { useTypeName } from './names';
import { useLeaveErrors } from './use-leave-errors';

const STATUS_STYLE: Record<LeaveRequest['status'], string> = {
  pending: 'border border-warning text-warning',
  approved: 'border border-success text-success',
  rejected: 'border border-danger text-danger',
  cancelled: 'border border-border text-muted-foreground',
};

const STATUS_ICON: Record<LeaveRequest['status'], LucideIcon> = {
  pending: Clock,
  approved: CheckCircle2,
  rejected: XCircle,
  cancelled: Ban,
};

interface RequestRowProps {
  request: LeaveRequest;
  /** Show who the request belongs to (lists of other people). */
  showEmployee?: boolean;
  /** Offer approve/reject. */
  decide?: boolean;
  /** Offer cancel (own requests, or an approver cancelling one of their people). */
  cancel?: boolean;
}

/** An icon at the left edge of the card, a bold label and the text on one line; long texts wrap beside the label. */
function NoteLine({
  icon: Icon,
  label,
  text,
  inset,
}: {
  icon: LucideIcon;
  label: string;
  text: string;
  /** Lines up with the icon and text of the project impact row below it instead (its border and padding). */
  inset?: boolean;
}) {
  return (
    <div
      className={cn('flex items-start gap-2 text-sm', inset && 'border-x border-transparent px-3')}
    >
      <Icon className="mt-0.5 size-4 shrink-0 text-accent-foreground" aria-hidden="true" />
      <p className="shrink-0 font-semibold">{label}</p>
      <p className="min-w-0 whitespace-pre-line break-words">{text}</p>
    </div>
  );
}

/** One leave request: dates, type, status and the actions the server says the caller may take. */
export function RequestRow({ request, showEmployee, decide, cancel }: RequestRowProps) {
  const { t, i18n } = useTranslation('leave');
  const language = i18n.resolvedLanguage ?? 'en';
  const typeName = useTypeName();
  const errors = useLeaveErrors();
  const approve = useDecideRequest('approve');
  const reject = useDecideRequest('reject');
  const cancelRequest = useDecideRequest('cancel');
  const [comment, setComment] = useState('');
  const [mode, setMode] = useState<'approve' | 'reject' | null>(null);

  const StatusIcon = STATUS_ICON[request.status];
  const tile = (date: string) => ({
    month: formatDay(date, language, { month: 'short' }),
    day: formatDay(date, language, { day: 'numeric' }),
    weekday: formatDay(date, language, { weekday: 'short' }),
  });
  const first = tile(request.startDate);
  const last = tile(request.endDate);
  const sameDay = request.startDate === request.endDate;
  const from = formatDay(request.startDate, language);
  const to = formatDay(request.endDate, language);
  const error = approve.error ?? reject.error ?? cancelRequest.error;
  const pending = approve.isPending || reject.isPending || cancelRequest.isPending;
  const name = `${request.employee.firstName} ${request.employee.lastName}`;
  const canDecide = decide && request.canApprove;
  const cancelButton = cancel && request.canCancel && (
    <Button
      variant="secondary"
      className={cn(decide && 'ml-auto')}
      disabled={pending}
      onClick={() => cancelRequest.mutate({ request })}
    >
      {cancelRequest.isPending ? t('requests.cancelling') : t('requests.cancel')}
    </Button>
  );

  const notes = showEmployee && (
    <>
      {request.reason && (
        <NoteLine
          icon={MessageSquareText}
          label={t('requests.note')}
          text={request.reason}
          inset={canDecide}
        />
      )}
      {request.decisionComment && (
        <NoteLine
          icon={MessageSquareReply}
          label={t('requests.commentLabel')}
          text={request.decisionComment}
          inset={canDecide}
        />
      )}
    </>
  );

  return (
    <li className={cn('rounded-xl glass p-4', showEmployee ? 'space-y-4' : 'space-y-2')}>
      <div
        className={cn(
          'flex flex-col justify-between gap-3 sm:flex-row',
          decide && 'sm:items-start',
        )}
      >
        <div
          className={cn(
            'min-w-0',
            showEmployee ? 'space-y-3' : 'space-y-2',
            !decide && 'sm:self-center',
          )}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div aria-hidden="true" className="flex shrink-0 items-center gap-1.5">
              {[first, ...(sameDay ? [] : [last])].map((part, index) => (
                <div key={index} className="flex items-center gap-1.5">
                  {index > 0 && <span className="text-muted-foreground">→</span>}
                  <div className="w-12 overflow-hidden rounded-lg border border-border bg-surface text-center">
                    <p className="bg-secondary py-0.5 text-[0.65rem] font-semibold uppercase leading-none text-secondary-foreground">
                      {part.month}
                    </p>
                    <p className="text-lg font-semibold leading-tight">{part.day}</p>
                    <p className="pb-0.5 text-[0.65rem] leading-none text-muted-foreground">
                      {part.weekday}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <div
              className={cn(
                'flex min-w-0 flex-col justify-center self-stretch',
                !showEmployee && 'rounded-lg border border-border bg-surface px-3 py-1.5',
              )}
            >
              {showEmployee && <p className="text-base font-semibold">{name}</p>}
              <p className={cn('text-sm', showEmployee ? 'text-muted-foreground' : 'font-medium')}>
                {request.startDate === request.endDate ? from : t('range', { from, to })}
              </p>
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                {request.leaveType ? (
                  <>
                    <span
                      className={cn(
                        'inline-block size-2.5 shrink-0 rounded-full',
                        COLOR_DOT[request.leaveType.color],
                      )}
                      aria-hidden="true"
                    />
                    {typeName(request.leaveType)}
                  </>
                ) : (
                  t('absent')
                )}
                {' · '}
                {t('days', {
                  count: request.days,
                  formattedCount: formatNumber(request.days, language),
                })}
              </p>
            </div>
          </div>
          {/* Beside the status and cancel column, so the button stays in the bottom right corner. */}
          {!decide && notes}
          {!showEmployee && request.reason && (
            <p className="text-sm text-muted-foreground">
              {t('requests.reason', { text: request.reason })}
            </p>
          )}
          {!showEmployee && request.decisionComment && (
            <p className="text-sm text-muted-foreground">
              {t('requests.comment', { text: request.decisionComment })}
            </p>
          )}
        </div>
        <div
          className={cn(
            'flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end',
            showEmployee && 'sm:gap-6',
          )}
        >
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold',
              STATUS_STYLE[request.status],
            )}
          >
            <StatusIcon className="size-3.5" aria-hidden="true" />
            {t(`status.${request.status}`)}
          </span>
          {!decide && cancelButton}
        </div>
      </div>

      {decide && notes}

      {error && <Alert tone="danger">{errors.apiError(error)}</Alert>}
      {canDecide && <ConflictsPanel requestId={request.id} name={name} />}

      {decide && (canDecide || cancelButton) ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {canDecide && (
              <>
                <Button
                  // Once a decision is being confirmed, the confirm button is the one filled action.
                  variant={mode ? 'secondary' : 'primary'}
                  aria-pressed={mode === 'approve'}
                  onClick={() => setMode(mode === 'approve' ? null : 'approve')}
                >
                  {t('approvals.approve')}
                </Button>
                <Button
                  variant="secondary"
                  aria-pressed={mode === 'reject'}
                  onClick={() => setMode(mode === 'reject' ? null : 'reject')}
                >
                  {t('approvals.reject')}
                </Button>
              </>
            )}
            {cancelButton}
          </div>
          {mode && (
            <div
              className="space-y-2"
              role="group"
              aria-label={`${name}: ${t(`approvals.${mode}`)}`}
            >
              <label className="block text-sm font-medium" htmlFor={`comment-${request.id}`}>
                {t('approvals.comment')}
              </label>
              <textarea
                id={`comment-${request.id}`}
                rows={2}
                maxLength={300}
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                className="min-h-11 w-full rounded-md glass px-3 py-2 text-base text-foreground md:text-sm"
              />
              <div className="flex gap-2">
                <Button
                  variant={mode === 'reject' ? 'danger' : 'primary'}
                  disabled={pending}
                  onClick={() =>
                    (mode === 'approve' ? approve : reject).mutate(
                      { request, comment: comment.trim() || undefined },
                      { onSuccess: () => setMode(null) },
                    )
                  }
                >
                  {pending
                    ? t('approvals.working')
                    : mode === 'approve'
                      ? t('approvals.confirmApprove')
                      : t('approvals.confirmReject')}
                </Button>
                <Button variant="ghost" onClick={() => setMode(null)}>
                  {t('approvals.cancel')}
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </li>
  );
}

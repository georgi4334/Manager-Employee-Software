import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useNavigate, Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { BackLink } from '@/components/ui/back-link';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { LateBadge } from '@/components/ui/late-badge';
import { ProgressBar } from '@/components/ui/progress-bar';
import { paths } from '@/config/paths';
import { useDeleteGoal } from '@/features/goals/api/delete-goal';
import { useGoal } from '@/features/goals/api/get-goal';
import { CheckIn } from '@/features/goals/components/check-in';
import { toneOf } from '@/features/goals/components/goal-card';
import { GoalForm } from '@/features/goals/components/goal-form';
import { KeyResults } from '@/features/goals/components/key-results';
import { useGoalErrors } from '@/features/goals/hooks/use-goal-errors';
import { isApiError } from '@/lib/api-error';
import { formatDay, formatDate } from '@/utils/format';

export default function GoalDetailPage() {
  const { id = '' } = useParams();
  const { t, i18n } = useTranslation('goals');
  const language = i18n.resolvedLanguage ?? 'en';
  const errors = useGoalErrors();
  const navigate = useNavigate();
  const query = useGoal(id);
  const remove = useDeleteGoal();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const goal = query.data;

  if (query.isPending) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {t('loading')}
      </p>
    );
  }
  if (query.isError || !goal) {
    return (
      <Card className="mx-auto max-w-3xl space-y-3 text-center">
        <Alert tone="danger">
          {isApiError(query.error, 'NOT_FOUND') ? t('notFound') : errors.apiError(query.error)}
        </Alert>
        <BackLink to={paths.goals.list.getHref()} className="self-center">
          {t('back')}
        </BackLink>
      </Card>
    );
  }

  const who =
    goal.scope === 'personal'
      ? `${goal.owner.firstName} ${goal.owner.lastName}`
      : goal.scope === 'team'
        ? (goal.team?.name ?? '')
        : t('scope.company');

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <BackLink to={paths.goals.list.getHref()}>{t('back')}</BackLink>
      <Card className="space-y-3">
        {editing ? (
          <GoalForm goal={goal} onDone={() => setEditing(false)} />
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h1 className="break-words text-2xl font-semibold">{goal.title}</h1>
              {goal.overdue && <LateBadge className="mt-1.5">{t('card.overdue')}</LateBadge>}
            </div>
            <p className="text-sm text-muted-foreground">
              {t(`scope.${goal.scope}`)} · {who} · {t(`status.${goal.status}`)}
              {goal.dueDate && ` · ${t('card.due', { date: formatDay(goal.dueDate, language) })}`}
            </p>
            {goal.description && (
              <p className="whitespace-pre-line break-words">{goal.description}</p>
            )}
            <ProgressBar
              pct={goal.progressPct}
              tone={toneOf(goal)}
              label={t('progressOf', { title: goal.title })}
            />
            {goal.parent && (
              <p className="text-sm">
                {t('alignedTo')}{' '}
                <Link
                  to={paths.goals.detail.getHref(goal.parent.id)}
                  className="text-primary underline"
                >
                  {goal.parent.title}
                </Link>{' '}
                ({t(`scope.${goal.parent.scope}`)})
              </p>
            )}
            {remove.isError && <Alert tone="danger">{errors.apiError(remove.error)}</Alert>}
            {goal.canEdit && (
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => setEditing(true)}>
                  {t('edit')}
                </Button>
                {confirming ? (
                  <>
                    <Button
                      disabled={remove.isPending}
                      onClick={() =>
                        remove.mutate(goal.id, {
                          onSuccess: () => void navigate(paths.goals.list.getHref()),
                        })
                      }
                    >
                      {t('confirmDelete')}
                    </Button>
                    <Button variant="ghost" onClick={() => setConfirming(false)}>
                      {t('form.cancel')}
                    </Button>
                  </>
                ) : (
                  <Button variant="ghost" onClick={() => setConfirming(true)}>
                    {t('delete')}
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </Card>

      <Card>
        <KeyResults goal={goal} />
      </Card>

      {goal.children.length > 0 && (
        <Card className="space-y-2">
          <h2 className="text-base font-semibold">{t('children')}</h2>
          <ul className="space-y-1">
            {goal.children.map((c) => (
              <li key={c.id} className="text-sm">
                <Link to={paths.goals.detail.getHref(c.id)} className="text-primary underline">
                  {c.title}
                </Link>{' '}
                · {t(`scope.${c.scope}`)} · {t('percent', { pct: c.progressPct })}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="space-y-3">
        <h2 className="text-base font-semibold">{t('checkIn.heading')}</h2>
        {goal.canEdit && <CheckIn goalId={goal.id} />}
        {goal.updates.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('checkIn.none')}</p>
        ) : (
          <ul className="space-y-2" aria-label={t('checkIn.heading')}>
            {goal.updates.map((u) => (
              <li key={u.id} className="rounded-lg border border-border p-3 text-sm">
                <p className="text-muted-foreground">
                  {u.author.firstName} {u.author.lastName} ·{' '}
                  {formatDate(u.createdAt, language, { dateStyle: 'medium', timeStyle: 'short' })} ·{' '}
                  {t('percent', { pct: u.progressPct })}
                </p>
                {u.comment && <p className="break-words">{u.comment}</p>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

import { GOAL_GROUP_ORDER, GOAL_SCOPES, GOAL_STATUSES, type GoalScope } from '@intime/contracts';
import { Target } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChoiceMenu } from '@/components/ui/choice-menu';
import { SearchField } from '@/components/ui/search-field';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { TabList } from '@/components/ui/tabs';
import { paths } from '@/config/paths';
import { useGoalTeams } from '@/features/goals/api/get-goal-teams';
import { useGoals, PAGE_SIZE } from '@/features/goals/api/get-goals';
import type { ListParams } from '@/features/goals/api/keys';
import { GoalCard, SCOPE_STYLE } from '@/features/goals/components/goal-card';
import { GoalForm } from '@/features/goals/components/goal-form';
import { useGoalErrors } from '@/features/goals/hooks/use-goal-errors';
import { usePermission } from '@/lib/authorization';

const SCOPE_FILTERS = ['all', ...GOAL_SCOPES] as const;
/** The widest goals first: what the company wants, then the teams, then each person. */

export default function GoalsPage() {
  const { t } = useTranslation('goals');
  const errors = useGoalErrors();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const canPersonal = usePermission('goal.manage_personal');
  const canTeam = usePermission('goal.manage_team');
  const canCompany = usePermission('goal.manage_company');
  const teams = useGoalTeams();
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<ListParams['status']>('open');
  const [page, setPage] = useState(1);
  const scopeParam = params.get('scope');
  const scope: ListParams['scope'] = SCOPE_FILTERS.find((s) => s === scopeParam) ?? 'all';

  // Only a changed search goes back to page 1: on opening the page nothing was typed, and a quick
  // "Next" must not be undone 300 ms later.
  useEffect(() => {
    if (search === q) return;
    const timer = setTimeout(() => {
      setQ(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, q]);

  const query = useGoals({ scope, status, q, page });
  const data = query.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  // Cosmetic: the server decides. A team goal can only be set for a team the caller may manage.
  const scopes = useMemo(() => {
    const list: GoalScope[] = [];
    if (canPersonal) list.push('personal');
    if (canTeam && (teams.data?.items.length ?? 0) > 0) list.push('team');
    if (canCompany) list.push('company');
    return list;
  }, [canPersonal, canTeam, canCompany, teams.data]);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      {scopes.length > 0 && !creating && (
        <Button onClick={() => setCreating(true)}>{t('new')}</Button>
      )}
      {creating && (
        <Card className="space-y-3">
          <h2 className="text-base font-semibold">{t('form.newTitle')}</h2>
          <GoalForm
            scopes={scopes}
            onDone={(id) => {
              setCreating(false);
              if (id) void navigate(paths.goals.detail.getHref(id));
            }}
          />
        </Card>
      )}

      <TabList
        mode="toggle"
        label={t('filters.scope')}
        tabs={SCOPE_FILTERS.map((name) => ({
          name,
          label: name === 'all' ? t('filters.allScopes') : t(`scope.${name}`),
        }))}
        value={scope}
        onChange={(name) => {
          const next = new URLSearchParams(params);
          if (name === 'all') next.delete('scope');
          else next.set('scope', name);
          setParams(next, { replace: true });
          setPage(1);
        }}
      />

      <div className="flex flex-col gap-2 sm:flex-row">
        <SearchField className="flex-1" label={t('search')} value={search} onChange={setSearch} />
        <ChoiceMenu
          className="sm:w-56"
          label={t('filters.status')}
          value={status}
          options={[
            { value: 'all', label: t('filters.allStatuses') },
            { value: 'open', label: t('filters.open') },
            ...GOAL_STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) })),
          ]}
          onChange={(next) => {
            setStatus(next);
            setPage(1);
          }}
        />
      </div>

      {query.isPending && (
        <SkeletonGroup label={t('loading')} className="space-y-4">
          {[0, 1, 2].map((n) => (
            <div key={n} className="space-y-3 rounded-xl glass p-4">
              <div className="flex items-start gap-3">
                <Skeleton className="size-11 shrink-0 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/5" />
                  <Skeleton className="h-3 w-1/4" />
                </div>
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <Skeleton className="h-2 w-full rounded-full" />
              <Skeleton className="h-3.5 w-2/5" />
            </div>
          ))}
        </SkeletonGroup>
      )}
      {query.isError && (
        <Card className="space-y-3 text-center">
          <Alert tone="danger">{errors.apiError(query.error)}</Alert>
          <Button onClick={() => void query.refetch()}>{t('retry')}</Button>
        </Card>
      )}
      {data && (
        <>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {t('total', { count: data.total })}
          </p>
          {data.items.length === 0 ? (
            <Card className="flex flex-col items-center gap-2 py-8 text-center">
              <Target className="size-8 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm text-muted-foreground">{t('empty')}</p>
            </Card>
          ) : scope === 'all' ? (
            // Grouped by scope; the server pages group after group, so a group continues on the next page.
            <div className="space-y-8">
              {GOAL_GROUP_ORDER.map((group) => {
                const items = data.items.filter((goal) => goal.scope === group);
                if (items.length === 0) return null;
                const GroupIcon = SCOPE_STYLE[group].icon;
                return (
                  <section key={group} aria-labelledby={`goals-${group}`} className="space-y-3">
                    <h2
                      id={`goals-${group}`}
                      className="flex items-center gap-2 text-base font-semibold"
                    >
                      <GroupIcon
                        className={`size-5 ${SCOPE_STYLE[group].text}`}
                        aria-hidden="true"
                      />
                      {t(`groups.${group}`)}
                      <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                        {data.scopeTotals?.[group] ?? items.length}
                      </span>
                    </h2>
                    <ul className="space-y-4" aria-labelledby={`goals-${group}`}>
                      {items.map((goal) => (
                        <GoalCard key={goal.id} goal={goal} />
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          ) : (
            <ul className="space-y-4" aria-label={t('title')}>
              {data.items.map((goal) => (
                <GoalCard key={goal.id} goal={goal} />
              ))}
            </ul>
          )}
          {pages > 1 && (
            <nav className="flex items-center justify-between gap-2" aria-label={t('pagination')}>
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                {t('previous')}
              </Button>
              <span className="text-sm text-muted-foreground">{t('page', { page, pages })}</span>
              <Button
                variant="secondary"
                disabled={page >= pages}
                onClick={() => setPage(page + 1)}
              >
                {t('next')}
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}

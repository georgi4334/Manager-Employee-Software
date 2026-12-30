import { type ProjectDetail } from '@intime/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { useProject } from '@/api/projects/get-project';
import { Alert } from '@/components/ui/alert';
import { BackLink } from '@/components/ui/back-link';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { paths } from '@/config/paths';
import { HealthBadge } from '@/features/projects/components/health-badge';
import { MilestonesSection } from '@/features/projects/components/milestones-section';
import { ProjectForm } from '@/features/projects/components/project-form';
import { TeamSection } from '@/features/projects/components/team-section';
import { Timeline } from '@/features/projects/components/timeline';
import { useProjectErrors } from '@/features/projects/hooks/use-project-errors';
import { ProjectTasksLink } from '@/features/tasks/components/project-tasks-link';
import { useToday } from '@/hooks/use-today';
import { isApiError } from '@/lib/api-error';
import { formatDay, formatNumber } from '@/utils/format';

export default function ProjectDetailPage() {
  const { t } = useTranslation('projects');
  const errors = useProjectErrors();
  const { id = '' } = useParams();
  const query = useProject(id);
  const today = useToday();

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <BackLink to={paths.projects.list.getHref()}>{t('back')}</BackLink>
      {query.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('loading')}
        </p>
      )}
      {query.isError &&
        (isApiError(query.error, 'NOT_FOUND') ? (
          <Card className="space-y-1 text-center">
            <CardTitle>{t('notFoundTitle')}</CardTitle>
            <p className="text-sm text-muted-foreground">{t('notFoundText')}</p>
          </Card>
        ) : (
          <Card className="space-y-3 text-center">
            <Alert tone="danger">{errors.apiError(query.error)}</Alert>
            <Button onClick={() => void query.refetch()}>{t('retry')}</Button>
          </Card>
        ))}
      {query.data && <Detail project={query.data} today={today} />}
    </div>
  );
}

function Detail({ project, today }: { project: ProjectDetail; today: string }) {
  const { t, i18n } = useTranslation('projects');
  const language = i18n.resolvedLanguage ?? 'en';
  const [editing, setEditing] = useState(false);

  return (
    <>
      <Card className="space-y-3">
        {editing ? (
          <>
            <CardTitle>{t('form.editTitle')}</CardTitle>
            <ProjectForm project={project} today={today} onDone={() => setEditing(false)} />
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h1 className="text-2xl font-semibold">{project.name}</h1>
                <p className="text-sm text-muted-foreground">
                  {project.code}
                  {project.client && ` · ${project.client.name}`}
                </p>
              </div>
              <HealthBadge project={project} />
            </div>
            {project.description && <p className="text-sm">{project.description}</p>}
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
              <Item label={t('overview.status')} value={t(`status.${project.status}`)} />
              <Item label={t('overview.priority')} value={t(`priority.${project.priority}`)} />
              <Item
                label={t('overview.billable')}
                value={project.isBillable ? t('overview.yes') : t('overview.no')}
              />
              <Item
                label={t('overview.lead')}
                value={
                  project.lead ? `${project.lead.firstName} ${project.lead.lastName}` : t('noLead')
                }
              />
              <Item
                label={t('overview.budget')}
                value={
                  project.budgetHours === null
                    ? t('overview.none')
                    : t('overview.hours', { hours: formatNumber(project.budgetHours, language) })
                }
              />
              <Item
                label={t('overview.period')}
                value={
                  project.endDate
                    ? t('period', {
                        from: formatDay(project.startDate, language),
                        to: formatDay(project.endDate, language),
                      })
                    : t('since', { from: formatDay(project.startDate, language) })
                }
              />
            </dl>
            {project.canEdit && (
              <Button variant="secondary" onClick={() => setEditing(true)}>
                {t('overview.edit')}
              </Button>
            )}
          </>
        )}
      </Card>

      <Card className="space-y-3">
        <CardTitle>{t('timeline.title')}</CardTitle>
        <Timeline project={project} today={today} />
      </Card>

      <MilestonesSection project={project} today={today} />
      <TeamSection project={project} today={today} />
      <ProjectTasksLink projectId={project.id} />
    </>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

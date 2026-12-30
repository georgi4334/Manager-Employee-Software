import type { ProjectSummary } from '@intime/contracts';
import { FolderKanban, Building2, CalendarDays } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Tile, Chip, initials } from '@/components/ui/tiles';
import { paths } from '@/config/paths';
import { formatDay } from '@/utils/format';
import { HealthBadge } from './health-badge';

export function ProjectRow({ project }: { project: ProjectSummary }) {
  const { t, i18n } = useTranslation('projects');
  const language = i18n.resolvedLanguage ?? 'en';
  const period = project.endDate
    ? t('period', {
        from: formatDay(project.startDate, language),
        to: formatDay(project.endDate, language),
      })
    : t('since', { from: formatDay(project.startDate, language) });
  return (
    <li>
      <Link
        to={paths.projects.detail.getHref(project.id)}
        className="flex h-full flex-col gap-4 rounded-xl glass p-4 transition-transform duration-[var(--dur-fast)] ease-[var(--ease-ios)] glass-hover motion-safe:hover:-translate-y-0.5"
      >
        <span className="flex items-start justify-between gap-2">
          <Tile>
            <FolderKanban className="size-5" />
          </Tile>
          <HealthBadge project={project} />
        </span>
        <span className="block min-w-0 space-y-1">
          <span className="block break-words text-base font-semibold leading-snug">
            {project.name}
          </span>
          <span className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
            {project.client && <Building2 className="size-3.5 shrink-0" aria-hidden="true" />}
            <span>
              {project.code}
              {project.client && ` · ${project.client.name}`}
            </span>
          </span>
        </span>
        <span className="flex flex-wrap gap-1.5">
          <Chip>{t(`priority.${project.priority}`)}</Chip>
        </span>
        <span className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border pt-3 text-sm text-muted-foreground">
          <span className="flex min-w-0 items-center gap-2">
            {project.lead && (
              <span
                aria-hidden="true"
                className="grid size-7 shrink-0 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground"
              >
                {initials(project.lead.firstName, project.lead.lastName)}
              </span>
            )}
            <span className="truncate">
              {project.lead
                ? t('lead', { name: `${project.lead.firstName} ${project.lead.lastName}` })
                : t('noLead')}
            </span>
          </span>
          <span className="flex items-center gap-1.5">
            <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
            {period}
          </span>
        </span>
      </Link>
    </li>
  );
}

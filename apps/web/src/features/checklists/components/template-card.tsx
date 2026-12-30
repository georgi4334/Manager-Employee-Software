import type { ChecklistKind, ChecklistTemplate } from '@intime/contracts';
import { CalendarRange, ListChecks, Zap } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Tile } from '@/components/ui/tiles';
import { paths } from '@/config/paths';
import { cn } from '@/utils/cn';
import { KIND_ICON, useOffsetText } from './ui';

/** The same colours as the kind pills: onboarding green, offboarding blue. */
const KIND: Record<ChecklistKind, { text: string; tile: string }> = {
  onboarding: { text: 'text-success', tile: 'bg-success text-success-foreground' },
  offboarding: { text: 'text-info', tile: 'bg-info text-info-foreground' },
};

/** A template: its kind, whether it starts by itself, how many steps it has and how long it runs. */
export function TemplateCard({ template }: { template: ChecklistTemplate }) {
  const { t } = useTranslation('checklists');
  const offsetText = useOffsetText();
  const { text, tile } = KIND[template.kind];
  const Icon = KIND_ICON[template.kind];
  const days = template.items.map((step) => step.offsetDays);
  const first = Math.min(...days);
  const last = Math.max(...days);

  return (
    <li className="relative flex flex-col gap-3 rounded-xl glass glass-hover p-4">
      <div className="flex items-start gap-3">
        <Tile className={tile}>
          <Icon className="size-5" />
        </Tile>
        <div className="min-w-0 flex-1 space-y-1">
          <Link
            to={paths.checklists.template.getHref(template.id)}
            className="block break-words text-base font-semibold leading-snug after:absolute after:inset-0 after:content-['']"
          >
            {template.name}
          </Link>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span className={cn('font-semibold', text)}>{t(`kind.${template.kind}`)}</span>
            {template.isDefault && (
              <span className="inline-flex items-center gap-1 rounded-full border border-primary px-2 py-0.5 text-xs font-semibold text-primary">
                <Zap className="size-3.5 shrink-0" aria-hidden="true" />
                {t('templates.default')}
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-border pt-3 text-sm">
        <span className="flex items-center gap-1.5">
          <ListChecks className="size-4 shrink-0" aria-hidden="true" />
          {t('templates.steps', { count: days.length })}
        </span>
        {days.length > 0 && (
          <span className="flex items-center gap-1.5">
            <CalendarRange className="size-4 shrink-0" aria-hidden="true" />
            {first === last
              ? offsetText(first)
              : t('templates.span', { from: offsetText(first), to: offsetText(last) })}
          </span>
        )}
      </div>
    </li>
  );
}

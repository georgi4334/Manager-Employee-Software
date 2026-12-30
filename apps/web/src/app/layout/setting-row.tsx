import { type LucideIcon, ChevronRight } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { Link } from 'react-router';
import type { PermissionRequirement } from '@/lib/authorization';

export interface SettingLink {
  to: string;
  icon: LucideIcon;
  label: string;
  hint: string;
  permission?: PermissionRequirement;
}

export function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h3
        id={id}
        className="mb-2 flex items-center gap-1.5 px-1 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
      >
        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
        {title}
      </h3>
      <div className="space-y-0.5">{children}</div>
    </section>
  );
}

export function SettingRow({ link, onClick }: { link: SettingLink; onClick: () => void }) {
  const labelId = useId();
  const hintId = useId();
  const Icon = link.icon;
  return (
    <Link
      to={link.to}
      onClick={onClick}
      aria-labelledby={labelId}
      aria-describedby={hintId}
      className="menu-item"
    >
      <span
        aria-hidden="true"
        className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground"
      >
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span id={labelId} className="block font-medium">
          {link.label}
        </span>
        <span id={hintId} className="block truncate text-xs text-muted-foreground">
          {link.hint}
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}

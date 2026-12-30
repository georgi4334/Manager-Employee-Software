import {
  Briefcase,
  CornerDownLeft,
  ListChecks,
  Search,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Crumbs } from '@/components/ui/path-link';
import { paths } from '@/config/paths';
import { usePresence } from '@/hooks/use-presence';
import { cn } from '@/utils/cn';
import { useStaticEntries } from './entries';
import { matchRanges, rank } from './match';
import { useDebouncedQuery } from './use-debounced-query';
import { usePaletteScopes, type PaletteScope } from './use-palette-scopes';
import { useRemoteSearch } from './use-remote-search';

type GroupId = 'actions' | 'pages' | 'people' | 'projects' | 'tasks';

interface Option {
  id: string;
  group: GroupId;
  label: string;
  /** A section's path, shown as crumbs instead of the flat label. */
  crumbs?: readonly string[];
  /** Second line: what this is or where it belongs. */
  detail?: string;
  to: string;
  icon: LucideIcon;
}

/** Pages and actions shown at once; the rest comes up by typing. */
const LOCAL_LIMIT = 8;
const GROUP_ORDER: GroupId[] = ['actions', 'pages', 'people', 'projects', 'tasks'];
/** The groups each scope shows; Pages covers pages, sections and actions. */
const SCOPE_GROUPS: Record<PaletteScope, readonly GroupId[]> = {
  all: GROUP_ORDER,
  pages: ['actions', 'pages'],
  people: ['people'],
  projects: ['projects'],
  tasks: ['tasks'],
};

/** A key cap, for the shortcut and the hints (decoration: the keys are also described to assistive tech). */
function Key({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-b-2 border-border bg-surface px-1.5 font-sans text-[0.6875rem] font-medium text-muted-foreground">
      {children}
    </kbd>
  );
}

/** The label with the typed words in bold (`matchRanges`); plain when nothing matches. */
function Highlight({ text, query }: { text: string; query: string }) {
  const ranges = matchRanges(query, text);
  if (ranges.length === 0) return <>{text}</>;
  const parts: ReactNode[] = [];
  let at = 0;
  for (const [start, end] of ranges) {
    if (start > at) parts.push(text.slice(at, start));
    parts.push(
      <mark key={start} className="bg-transparent font-bold text-foreground">
        {text.slice(start, end)}
      </mark>,
    );
    at = end;
  }
  if (at < text.length) parts.push(text.slice(at));
  return <>{parts}</>;
}

const onMac = () =>
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

const isShortcut = (event: globalThis.KeyboardEvent) =>
  (event.ctrlKey || event.metaKey) &&
  !event.altKey &&
  // The physical key, so Ctrl+K also works on Cyrillic and other non-Latin layouts.
  (event.code === 'KeyK' || event.key.toLowerCase() === 'k');

/**
 * The header search (docs/adr/0039-command-palette.md): a button, Ctrl+K / ⌘K, and the dialog with pages, actions,
 * people, projects and tasks. Choosing an entry only navigates.
 */
export function CommandPalette() {
  const { t } = useTranslation('palette');
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (!isShortcut(event)) return;
      event.preventDefault();
      setOpen((current) => !current);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        className="flex min-h-11 min-w-11 items-center justify-center gap-2.5 rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:mr-2 md:w-72 md:justify-start md:border md:border-border md:bg-surface md:px-4 md:text-sm md:hover:border-brand md:hover:bg-surface md:focus-visible:border-brand lg:w-[26rem]"
      >
        <Search className="size-5 shrink-0 md:size-4" aria-hidden="true" />
        <span className="sr-only md:not-sr-only md:min-w-0 md:flex-1 md:truncate md:text-left">
          {t('trigger')}
        </span>
        <span aria-hidden="true" className="hidden shrink-0 items-center gap-1 md:flex">
          <Key>{onMac() ? '⌘' : t('keys.ctrl')}</Key>
          <Key>K</Key>
        </span>
      </button>
      <PaletteDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function PaletteDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const presence = usePresence(open);
  if (!presence.mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center p-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:p-6 md:pt-[12vh]">
      <div
        aria-hidden="true"
        data-state={presence.state}
        className="motion-fade scrim absolute inset-0"
        onClick={onClose}
      />
      {open && <Panel state={presence.state} onClose={onClose} />}
    </div>,
    document.body,
  );
}

function Panel({ state, onClose }: { state: string; onClose: () => void }) {
  const { t } = useTranslation('palette');
  const navigate = useNavigate();
  const ids = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const scopes = usePaletteScopes();
  const [scope, setScope] = useState<PaletteScope>('all');
  const q = useDebouncedQuery(text);
  const remote = useRemoteSearch(q, scope);
  const entries = useStaticEntries();

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    input.current?.focus();
    return () => {
      document.body.style.overflow = scroll;
      opener?.focus?.();
    };
  }, []);

  const options = useMemo<Option[]>(() => {
    const local = rank(text, entries, (e) => e.label);
    const actions = local
      .filter((e) => e.kind === 'action')
      .slice(0, text.trim() ? LOCAL_LIMIT : 4)
      .map((e): Option => ({ ...e, group: 'actions' }));
    const pages = local
      .filter((e) => e.kind !== 'action')
      .slice(0, LOCAL_LIMIT)
      .map((e): Option => ({ ...e, group: 'pages' }));
    // Remote results belong to the query they were asked for; while typing on they stay until the next answer.
    const fresh = q !== '' && text.trim() !== '';
    const people = fresh
      ? remote.people.map((p): Option => ({
          id: `person:${p.id}`,
          group: 'people',
          label: `${p.firstName} ${p.lastName}`,
          detail: [p.jobTitle, p.department?.name].filter(Boolean).join(' · ') || undefined,
          to: paths.employees.detail.getHref(p.id),
          icon: UserRound,
        }))
      : [];
    const projects = fresh
      ? remote.projects.map((p): Option => ({
          id: `project:${p.id}`,
          group: 'projects',
          label: p.name,
          detail: p.client ? `${p.code} · ${p.client.name}` : p.code,
          to: paths.projects.detail.getHref(p.id),
          icon: Briefcase,
        }))
      : [];
    const tasks = fresh
      ? remote.tasks.map((task): Option => ({
          id: `task:${task.id}`,
          group: 'tasks',
          label: task.title,
          detail: `${task.key} · ${task.project.name}`,
          to: paths.tasks.getHref({ project: task.project.id, q: task.key }),
          icon: ListChecks,
        }))
      : [];
    const byGroup: Record<GroupId, Option[]> = { actions, pages, people, projects, tasks };
    // With a query, places come before actions; on an empty palette, actions are the quick start.
    const order: GroupId[] = text.trim()
      ? ['pages', 'actions', 'people', 'projects', 'tasks']
      : GROUP_ORDER;
    return order
      .filter((group) => SCOPE_GROUPS[scope].includes(group))
      .flatMap((group) => byGroup[group]);
  }, [text, entries, q, scope, remote.people, remote.projects, remote.tasks]);

  const current = Math.min(active, Math.max(0, options.length - 1));
  const optionId = (index: number) => `${ids}-option-${index}`;

  useEffect(() => {
    document.getElementById(optionId(current))?.scrollIntoView?.({ block: 'nearest' });
  });

  const choose = (option: Option | undefined) => {
    if (!option) return;
    onClose();
    void navigate(option.to);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const last = options.length - 1;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive(current >= last ? 0 : current + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive(current <= 0 ? last : current - 1);
    } else if (event.key === 'Home' && event.ctrlKey) {
      event.preventDefault();
      setActive(0);
    } else if (event.key === 'End' && event.ctrlKey) {
      event.preventDefault();
      setActive(last);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(options[current]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'Tab') {
      // The input is the only stop: Tab and Shift+Tab switch the scope, the arrows move through the options.
      event.preventDefault();
      const at = scopes.indexOf(scope);
      const next = (at + (event.shiftKey ? -1 : 1) + scopes.length) % scopes.length;
      pickScope(scopes[next] ?? 'all', false);
    }
  };

  const pickScope = (next: PaletteScope, refocus: boolean) => {
    setScope(next);
    setActive(0);
    if (refocus) input.current?.focus();
  };

  const groups = GROUP_ORDER.map((group) => ({
    group,
    items: options
      .map((option, index) => ({ option, index }))
      .filter(({ option }) => option.group === group),
  }))
    .filter((g) => g.items.length > 0)
    .sort((a, b) => a.items[0]!.index - b.items[0]!.index);

  const listId = `${ids}-list`;
  const typed = text.trim() !== '';
  const remoteScope = scope !== 'pages';
  const waiting = remoteScope && text.trim().length >= 2 && (remote.searching || q !== text.trim());
  const status = waiting ? t('searching') : t('results', { count: options.length });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('title')}
      data-state={state}
      className="motion-pop menu-panel relative flex max-h-[80dvh] w-full max-w-xl flex-col p-0"
    >
      <div className="flex items-center gap-3 border-b border-border px-4">
        <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          ref={input}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={options.length > 0 ? optionId(current) : undefined}
          aria-label={t('label')}
          placeholder={t('placeholder')}
          maxLength={100}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          className="min-h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
      </div>

      <div className="border-b border-border px-3 py-2">
        <div
          role="radiogroup"
          aria-label={t('scope.label')}
          className="-mx-1 flex gap-1.5 overflow-x-auto px-1"
        >
          {scopes.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={option === scope}
              tabIndex={-1}
              onClick={() => pickScope(option, true)}
              className={cn(
                'min-h-11 shrink-0 rounded-full border px-3.5 text-sm transition-colors md:min-h-8',
                option === scope
                  ? 'border-transparent bg-accent font-semibold text-accent-foreground'
                  : 'border-border text-muted-foreground hover:bg-surface-muted hover:text-foreground',
              )}
            >
              {t(`scope.${option}`)}
            </button>
          ))}
        </div>
        {!typed && <p className="px-1 pt-2 text-sm text-muted-foreground">{t('tip')}</p>}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {scope === 'all' ? status : `${t(`scope.${scope}`)}: ${status}`}
      </p>

      <div id={listId} role="listbox" aria-label={t('label')} className="overflow-y-auto p-2">
        {groups.map(({ group, items }) => (
          <div key={group} role="group" aria-labelledby={`${ids}-${group}`} className="pb-1">
            <div
              id={`${ids}-${group}`}
              role="presentation"
              className="px-3 pb-1 pt-2 text-xs font-semibold text-muted-foreground"
            >
              {t(`groups.${group}`)}
            </div>
            {items.map(({ option, index }) => {
              const Icon = option.icon;
              const selected = index === current;
              return (
                <div
                  key={option.id}
                  id={optionId(index)}
                  role="option"
                  aria-selected={selected}
                  onMouseMove={() => active !== index && setActive(index)}
                  onClick={() => choose(option)}
                  className="menu-item flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2"
                  data-active={selected ? 'true' : undefined}
                >
                  <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    {option.crumbs ? (
                      <Crumbs parts={option.crumbs} className="font-medium" />
                    ) : (
                      <span className="block truncate font-medium">
                        <Highlight text={option.label} query={text} />
                      </span>
                    )}
                    {option.detail && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {option.detail}
                      </span>
                    )}
                  </span>
                  <span className="sr-only">{t(`kinds.${group}`)}</span>
                  {selected && (
                    <CornerDownLeft
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            })}
          </div>
        ))}
        {options.length === 0 && !waiting && typed && (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">{t('empty')}</p>
        )}
        {waiting && <p className="px-3 py-2 text-sm text-muted-foreground">{t('searching')}</p>}
        {remote.failed && !waiting && (
          <p className="px-3 py-2 text-sm text-danger">{t('failed')}</p>
        )}
      </div>

      <div className="hidden items-center gap-4 border-t border-border px-4 py-2 text-xs text-muted-foreground md:flex">
        <span aria-hidden="true" className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-1.5">
            <Key>↑</Key>
            <Key>↓</Key>
            {t('hints.move')}
          </span>
          <span className="flex items-center gap-1.5">
            <Key>↵</Key>
            {t('hints.open')}
          </span>
          <span className="flex items-center gap-1.5">
            <Key>Tab</Key>
            {t('hints.scope')}
          </span>
          <span className="flex items-center gap-1.5">
            <Key>Esc</Key>
            {t('hints.close')}
          </span>
        </span>
        <span className="ml-auto shrink-0 tabular-nums" aria-hidden="true">
          {status}
        </span>
      </div>
    </div>
  );
}

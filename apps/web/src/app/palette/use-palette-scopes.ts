import { usePermission } from '@/lib/authorization';

/** What the palette searches in: everything, or one kind (docs/adr/0039-command-palette.md). */
export type PaletteScope = 'all' | 'pages' | 'people' | 'projects' | 'tasks';

/** The scopes the person can use: People, Projects and Tasks only with the permission of their page. */
export function usePaletteScopes(): PaletteScope[] {
  const canPeople = usePermission('employee.view_directory');
  const canProjects = usePermission('project.view');
  const canTasks = usePermission('task.view');
  return [
    'all',
    'pages',
    ...(canPeople ? (['people'] as const) : []),
    ...(canProjects ? (['projects'] as const) : []),
    ...(canTasks ? (['tasks'] as const) : []),
  ];
}

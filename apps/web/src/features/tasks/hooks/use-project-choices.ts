import type { Task } from '@intime/contracts';
import { useMemo } from 'react';
import { useProject } from '@/api/projects/get-project';

/** Who can take a task of the project, and its milestones; what the task already has stays a choice. */
export function useProjectChoices(projectId: string, task?: Task) {
  const project = useProject(projectId);
  const people = useMemo(() => {
    const found = new Map<string, string>();
    const detail = project.data;
    if (detail?.lead) found.set(detail.lead.id, `${detail.lead.firstName} ${detail.lead.lastName}`);
    for (const a of detail?.assignments ?? []) {
      found.set(a.employee.id, `${a.employee.firstName} ${a.employee.lastName}`);
    }
    if (task?.assignee) {
      found.set(task.assignee.id, `${task.assignee.firstName} ${task.assignee.lastName}`);
    }
    return [...found];
  }, [project.data, task]);
  const milestones = useMemo(() => {
    const found = new Map((project.data?.milestones ?? []).map((m) => [m.id, m.title]));
    if (task?.milestone) found.set(task.milestone.id, task.milestone.title);
    return [...found];
  }, [project.data, task]);
  return { loaded: Boolean(project.data), people, milestones };
}

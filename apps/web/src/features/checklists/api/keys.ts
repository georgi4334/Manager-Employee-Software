import type { ChecklistQuery } from '@intime/contracts';

export interface ListParams {
  kind: ChecklistQuery['kind'];
  status: ChecklistQuery['status'];
  page: number;
  /** Only the checklists about this person (the employee profile). */
  employeeId?: string;
}

/** Everything under "checklists" is user data: signing out removes it (see clearSession). */
export const checklistKeys = {
  all: ['checklists'] as const,
  list: (params: ListParams) => ['checklists', 'list', params] as const,
  detail: (id: string) => ['checklists', 'detail', id] as const,
  mine: ['checklists', 'mine'] as const,
  templates: ['checklists', 'templates'] as const,
  template: (id: string) => ['checklists', 'template', id] as const,
};

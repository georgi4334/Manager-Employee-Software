import type { ChecklistKind, ChecklistResponsible } from '@intime/contracts';

/** Steps most checklists have, by date: one tap adds them to a new template (names in `templates.suggest`). */
export const SUGGESTED_STEPS = {
  onboarding: [
    { key: 'laptop', responsible: 'hr', offsetDays: -5 },
    { key: 'contract', responsible: 'employee', offsetDays: -3 },
    { key: 'accounts', responsible: 'hr', offsetDays: -1 },
    { key: 'welcome', responsible: 'manager', offsetDays: 0 },
    { key: 'handbook', responsible: 'employee', offsetDays: 3 },
    { key: 'dataProtection', responsible: 'employee', offsetDays: 7 },
    { key: 'firstMonth', responsible: 'manager', offsetDays: 30 },
  ],
  offboarding: [
    { key: 'handover', responsible: 'employee', offsetDays: -5 },
    { key: 'exitInterview', responsible: 'hr', offsetDays: -3 },
    { key: 'farewell', responsible: 'manager', offsetDays: -1 },
    { key: 'returnEquipment', responsible: 'employee', offsetDays: 0 },
    { key: 'closeAccounts', responsible: 'hr', offsetDays: 1 },
    { key: 'finalDocuments', responsible: 'hr', offsetDays: 14 },
  ],
} as const satisfies Record<
  ChecklistKind,
  readonly { key: string; responsible: ChecklistResponsible; offsetDays: number }[]
>;

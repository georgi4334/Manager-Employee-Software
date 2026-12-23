import type { Prisma } from '../../generated/prisma/client.js';

export const PROJECT_SELECT = {
  id: true,
  code: true,
  name: true,
  description: true,
  clientId: true,
  status: true,
  priority: true,
  isBillable: true,
  budgetHours: true,
  startDate: true,
  endDate: true,
  leadEmployeeId: true,
  client: { select: { id: true, name: true } },
  lead: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.ProjectSelect;
export type ProjectRow = Prisma.ProjectGetPayload<{ select: typeof PROJECT_SELECT }>;

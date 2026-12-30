/** Under "employees" (see api/employees/keys.ts), so signing out removes them with the rest of the personal data. */
export const compensationKeys = {
  of: (employeeId: string) => ['employees', 'compensation', employeeId] as const,
};

export const scheduleKeys = {
  of: (employeeId: string) => ['employees', 'schedule', employeeId] as const,
};

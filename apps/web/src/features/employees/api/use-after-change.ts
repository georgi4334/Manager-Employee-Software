import type { Employee } from '@intime/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { employeeKeys } from '@/api/employees/keys';

/** After any change, the lists and the person's own record are stale; the changed record is already fresh. */
export function useAfterChange() {
  const client = useQueryClient();
  return (employee: Employee) => {
    client.setQueryData(employeeKeys.detail(employee.id), employee);
    if (employee.isSelf) client.setQueryData(employeeKeys.me, employee);
    void client.invalidateQueries({ queryKey: ['employees', 'list'] });
  };
}

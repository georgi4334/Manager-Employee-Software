import type { PersonalDataExport } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { saveJson } from '@/utils/download';

export const getEmployeeExport = (employeeId: string) =>
  apiRequest<PersonalDataExport>(`/privacy/export/${employeeId}`);

export function useDownloadEmployeeData(employeeId: string) {
  return useMutation({
    mutationFn: async () =>
      saveJson(await getEmployeeExport(employeeId), `intime-data-export-${employeeId}.json`),
  });
}

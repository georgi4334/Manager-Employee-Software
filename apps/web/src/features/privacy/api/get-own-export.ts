import type { PersonalDataExport } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { saveJson } from '@/utils/download';

export const getOwnExport = () => apiRequest<PersonalDataExport>('/privacy/export');

export function useDownloadOwnData() {
  return useMutation({
    mutationFn: async () => saveJson(await getOwnExport(), 'intime-data-export.json'),
  });
}

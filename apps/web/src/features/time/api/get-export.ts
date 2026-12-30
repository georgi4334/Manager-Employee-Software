import { type ExportData, timeExportCsv } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { saveText } from '@/utils/download';
import type { ReportParams } from './keys';
import { periodQuery } from './period-query';

export const getExport = (p: Omit<ReportParams, 'groupBy'>) =>
  apiRequest<ExportData>(`/time/reports/export?${periodQuery(p)}`);

/** Fetches the approved hours and saves them as a CSV file in the browser. */
export function useExportHours() {
  return useMutation({
    mutationFn: async (params: Omit<ReportParams, 'groupBy'>) => {
      const data = await getExport(params);
      saveText(timeExportCsv(data.rows), `approved-hours-${data.from}-${data.to}.csv`, 'text/csv');
      return data.rows.length;
    },
  });
}

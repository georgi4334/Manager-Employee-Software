import type { OrgChart } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { orgKeys } from './keys';

export const getChart = () => apiRequest<OrgChart>('/org/chart');

export const getChartQueryOptions = () =>
  queryOptions({
    queryKey: orgKeys.chart,
    queryFn: getChart,
    retry: false,
  });

export const useChart = () => useQuery(getChartQueryOptions());

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  normalizeDashboard,
  type DashboardLayout,
  type DashboardSpan,
  type DashboardWidget,
} from '@intime/contracts';
import { dashboardKeys, fetchLayout, resetLayout, saveLayout } from './api';

/** The layout with one width per widget (an older API answers without widths: the defaults apply). */
async function fetchNormalized(): Promise<DashboardLayout> {
  const layout = await fetchLayout();
  return { ...layout, ...normalizeDashboard(layout.widgets, layout.spans ?? []) };
}

export const useDashboardLayout = () =>
  useQuery({ queryKey: dashboardKeys.layout, queryFn: fetchNormalized, retry: false });

/** The answer is the stored layout, so it goes straight into the cache. */
function useLayoutMutation<V>(run: (v: V) => Promise<DashboardLayout>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: V) => {
      const layout = await run(v);
      return { ...layout, ...normalizeDashboard(layout.widgets, layout.spans ?? []) };
    },
    onSuccess: (layout) => client.setQueryData(dashboardKeys.layout, layout),
  });
}

export const useSaveLayout = () =>
  useLayoutMutation((body: { widgets: DashboardWidget[]; spans: DashboardSpan[] }) =>
    saveLayout(body),
  );
export const useResetLayout = () => useLayoutMutation(() => resetLayout());

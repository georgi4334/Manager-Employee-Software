import { type DashboardLayout, normalizeDashboard } from '@intime/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { dashboardKeys } from './keys';

/** The answer is the stored layout, so it goes straight into the cache. */
export function useLayoutMutation<V>(run: (v: V) => Promise<DashboardLayout>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: V) => {
      const layout = await run(v);
      return { ...layout, ...normalizeDashboard(layout.widgets, layout.spans ?? []) };
    },
    onSuccess: (layout) => client.setQueryData(dashboardKeys.layout, layout),
  });
}

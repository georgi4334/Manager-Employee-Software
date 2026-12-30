import type { UpdateWorkspaceSettingsRequest, WorkspaceSettings } from '@intime/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { authKeys } from '@/lib/auth';
import { workspaceKeys } from './keys';

const saveSettings = (body: UpdateWorkspaceSettingsRequest) =>
  apiRequest<WorkspaceSettings>('/settings/workspace', { method: 'PUT', body });

/** The answer is the new settings; the signed-in user is reloaded so the new name shows at once. */
export function useSaveWorkspaceSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: saveSettings,
    onSuccess: (settings) => {
      client.setQueryData(workspaceKeys.settings, settings);
      void client.invalidateQueries({ queryKey: authKeys.me });
    },
  });
}

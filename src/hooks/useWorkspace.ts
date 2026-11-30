import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useTheme } from '@/contexts/ThemeContext';
import { fetchIntegrationHealth, fetchWorkspace, processDueReminders } from '@/services/dataService';

export const WORKSPACE_QUERY_KEY = ['lifeloop', 'workspace'] as const;
export const HEALTH_QUERY_KEY = ['lifeloop', 'health'] as const;

export function useWorkspace() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const { setTheme } = useTheme();

  const workspaceQuery = useQuery({
    queryKey: [...WORKSPACE_QUERY_KEY, user?.id ?? 'anon'],
    queryFn: () => fetchWorkspace(user?.id),
    enabled: Boolean(user),
    staleTime: 15_000,
  });

  const healthQuery = useQuery({
    queryKey: HEALTH_QUERY_KEY,
    queryFn: fetchIntegrationHealth,
    staleTime: 30_000,
  });

  // Sync theme if profile specifies one on initial load
  useEffect(() => {
    const profileTheme = workspaceQuery.data?.profile?.theme;
    if (profileTheme === 'dark' || profileTheme === 'light') {
      const saved = localStorage.getItem('lifeloop_theme_v1');
      if (!saved) setTheme(profileTheme);
    }
  }, [workspaceQuery.data?.profile?.theme, setTheme]);

  // Fallback in-app reminder scheduler poller
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    const tick = async () => {
      try {
        const res = await processDueReminders();
        if (!cancelled && res.processed > 0) {
          queryClient.invalidateQueries({ queryKey: WORKSPACE_QUERY_KEY });
          for (const note of res.notifications) {
            if (note.status === 'failed') {
              pushToast({
                kind: 'error',
                title: 'Reminder Email Failed',
                description: note.error ? `${note.message} (${note.error})` : note.message,
              });
            } else {
              pushToast({
                kind: 'info',
                title: 'Reminder Due',
                description: note.message,
              });
            }
          }
        }
      } catch {
        // silent background check
      }
    };

    tick();
    const interval = setInterval(tick, 30_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [user, queryClient, pushToast]);

  const invalidateWorkspace = () => queryClient.invalidateQueries({ queryKey: WORKSPACE_QUERY_KEY });

  return {
    ...workspaceQuery,
    health: healthQuery.data,
    healthLoading: healthQuery.isLoading,
    refetchHealth: healthQuery.refetch,
    invalidateWorkspace,
  };
}

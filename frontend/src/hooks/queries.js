import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/apiClient.js';
import { useAuthStore } from '../store/authStore.js';

// A single shared TanStack Query cache is what makes Kanban/List/Calendar stay in sync
// (Product Spec §2.1 / Build Instructions Phase 9 acceptance criteria) — every view reads
// tasks through useTasks() below, so a mutation invalidating ['tasks', projectId] updates
// all three views at once without any bespoke cross-view event system.

export function useAuthMutations() {
  const login = useAuthStore((s) => s.login);
  const loginMutation = useMutation({
    mutationFn: (input) => api.post('/auth/login', input),
    onSuccess: (data) => login(data.user, data.token),
  });
  const signupMutation = useMutation({
    mutationFn: (input) => api.post('/auth/signup', input),
    onSuccess: (data) => login(data.user, data.token),
  });
  return { loginMutation, signupMutation };
}

export function useProjects(includeArchived = false) {
  return useQuery({
    queryKey: ['projects', { includeArchived }],
    queryFn: () => api.get(`/projects?includeArchived=${includeArchived}`),
  });
}

export function useProject(projectId) {
  return useQuery({
    queryKey: ['project', projectId],
    queryFn: () => api.get(`/projects/${projectId}`),
    enabled: Boolean(projectId),
  });
}

const viewPreferenceKey = (userId, projectId) => `teamflow:view-preference:${userId}:${projectId}`;

function normalizeViewMode(viewMode) {
  if (viewMode === 'list' || viewMode === 'calendar') return viewMode;
  return 'kanban';
}

function readStoredViewMode(userId, projectId) {
  if (!userId || !projectId || typeof localStorage === 'undefined') return 'kanban';
  try {
    return normalizeViewMode(localStorage.getItem(viewPreferenceKey(userId, projectId)));
  } catch {
    return 'kanban';
  }
}

function writeStoredViewMode(userId, projectId, viewMode) {
  if (!userId || !projectId || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(viewPreferenceKey(userId, projectId), viewMode);
  } catch {
    // Ignore storage failures and keep the backend preference as the source of truth.
  }
}

export function useProjectViewPreference(projectId) {
  const userId = useAuthStore((s) => s.user?.id);
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState(() => readStoredViewMode(userId, projectId));
  const remotePreferenceQuery = useQuery({
    queryKey: ['project-view-preference', userId, projectId],
    queryFn: () => api.get(`/users/me/projects/${projectId}/view-preference`),
    enabled: Boolean(userId && projectId),
  });

  useEffect(() => {
    setViewMode(readStoredViewMode(userId, projectId));
  }, [userId, projectId]);

  useEffect(() => {
    if (!remotePreferenceQuery.data?.viewMode) return;
    writeStoredViewMode(userId, projectId, remotePreferenceQuery.data.viewMode);
    setViewMode(remotePreferenceQuery.data.viewMode);
  }, [projectId, remotePreferenceQuery.data?.viewMode, userId]);

  const savePreference = useMutation({
    mutationFn: (nextViewMode) => api.put(`/users/me/projects/${projectId}/view-preference`, { viewMode: nextViewMode }),
    onSuccess: (data) => {
      writeStoredViewMode(userId, projectId, data.viewMode);
      queryClient.setQueryData(['project-view-preference', userId, projectId], data);
      setViewMode(data.viewMode);
    },
  });

  const setPreference = (nextViewMode) => {
    const previousViewMode = viewMode;
    writeStoredViewMode(userId, projectId, nextViewMode);
    setViewMode(nextViewMode);
    savePreference.mutate(nextViewMode, {
      onError: () => {
        writeStoredViewMode(userId, projectId, previousViewMode);
        setViewMode(previousViewMode);
      },
    });
  };

  return {
    viewMode,
    setViewMode: setPreference,
    isLoading: remotePreferenceQuery.isLoading,
    isError: remotePreferenceQuery.isError,
    refetch: remotePreferenceQuery.refetch,
  };
}

export function useArchiveProject(projectId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.delete(`/projects/${projectId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['project', projectId] });
      qc.invalidateQueries({ queryKey: ['projects'] });
    },
  });
}

export function useCreateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input) => api.post('/projects', input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['projects'] }),
  });
}

export function useUpdateProject(projectId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input) => api.put(`/projects/${projectId}`, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['project', projectId] });
      qc.invalidateQueries({ queryKey: ['projects'] });
    },
  });
}

export function useAddMember(projectId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input) => api.post(`/projects/${projectId}/members`, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['project', projectId] }),
  });
}

export function useTasks(projectId, filters = {}) {
  const query = new URLSearchParams(filters).toString();
  return useQuery({
    queryKey: ['tasks', projectId, filters],
    queryFn: () => api.get(`/projects/${projectId}/tasks${query ? `?${query}` : ''}`),
    enabled: Boolean(projectId),
  });
}

export function useTask(taskId) {
  return useQuery({
    queryKey: ['task', taskId],
    queryFn: () => api.get(`/tasks/${taskId}`),
    enabled: Boolean(taskId),
  });
}

export function useCreateTask(projectId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input) => api.post(`/projects/${projectId}/tasks`, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks', projectId] }),
  });
}

// Returns { warnings } alongside the mutation result so the caller can surface a
// non-blocking toast (Product Spec §4.2) without treating it as an error.
export function useUpdateTask(projectId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, input }) => api.put(`/tasks/${taskId}`, input),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ['tasks', projectId] });
      qc.invalidateQueries({ queryKey: ['task', variables.taskId] });
    },
    // Optimistic locking (409) surfaces here — the caller's onError should prompt a refresh.
  });
}

export function useDeleteTask(projectId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (taskId) => api.delete(`/tasks/${taskId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks', projectId] }),
  });
}

export function useAddDependency(projectId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, relatedTaskId }) => api.post(`/tasks/${taskId}/relations`, { relatedTaskId }),
    onSuccess: (_d, variables) => {
      qc.invalidateQueries({ queryKey: ['tasks', projectId] });
      qc.invalidateQueries({ queryKey: ['task', variables.taskId] });
    },
  });
}

export function useComments(entityType, entityId) {
  const path = entityType === 'TASK' ? `/tasks/${entityId}/comments` : `/rcas/${entityId}/comments`;
  return useQuery({ queryKey: ['comments', entityType, entityId], queryFn: () => api.get(path), enabled: Boolean(entityId) });
}

export function useAddComment(entityType, entityId) {
  const qc = useQueryClient();
  const path = entityType === 'TASK' ? `/tasks/${entityId}/comments` : `/rcas/${entityId}/comments`;
  return useMutation({
    mutationFn: (content) => api.post(path, { content }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['comments', entityType, entityId] }),
  });
}

export function useActivity(entityType, entityId) {
  const path = entityType === 'TASK' ? `/tasks/${entityId}/activity` : `/rcas/${entityId}/activity`;
  return useQuery({ queryKey: ['activity', entityType, entityId], queryFn: () => api.get(path), enabled: Boolean(entityId) });
}

export function useAttachments(entityType, entityId) {
  const path = entityType === 'TASK' ? `/tasks/${entityId}/attachments` : `/rcas/${entityId}/attachments`;
  return useQuery({ queryKey: ['attachments', entityType, entityId], queryFn: () => api.get(path), enabled: Boolean(entityId) });
}

export function useUploadAttachment(entityType, entityId) {
  const qc = useQueryClient();
  const confirmPath = entityType === 'TASK' ? `/tasks/${entityId}/attachments` : `/rcas/${entityId}/attachments`;
  return useMutation({
    mutationFn: async (file) => {
      const target = await api.post('/attachments/presign', {
        entityType, entityId, fileName: file.name, mimeType: file.type || 'application/octet-stream', fileSize: file.size,
      });
      await api.putRaw(target.uploadUrl.replace('/api', ''), file, { 'Content-Type': file.type || 'application/octet-stream' });
      return api.post(confirmPath, { fileKey: target.fileKey, fileName: file.name, fileSize: file.size, mimeType: file.type || 'application/octet-stream' });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['attachments', entityType, entityId] }),
  });
}

export function useRcas(projectId) {
  return useQuery({ queryKey: ['rcas', projectId], queryFn: () => api.get(`/projects/${projectId}/rcas`), enabled: Boolean(projectId) });
}

export function useRca(rcaId) {
  return useQuery({ queryKey: ['rca', rcaId], queryFn: () => api.get(`/rcas/${rcaId}`), enabled: Boolean(rcaId) });
}

export function useCreateRca(projectId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input) => api.post(`/projects/${projectId}/rcas`, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rcas', projectId] }),
  });
}

export function useUpdateRcaSection(rcaId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sectionId, content }) => api.put(`/rcas/${rcaId}/sections/${sectionId}`, { content }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rca', rcaId] }),
  });
}

export function useSubmitRca(rcaId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (reviewerIds) => api.post(`/rcas/${rcaId}/submit`, { reviewerIds }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rca', rcaId] }),
  });
}

export function useSubmitReview(rcaId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input) => api.post(`/rcas/${rcaId}/reviews`, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rca', rcaId] }),
  });
}

export function useReassignReviewer(rcaId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ oldUserId, newUserId }) => api.post(`/rcas/${rcaId}/reviewers/${oldUserId}/reassign`, { newUserId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rca', rcaId] }),
  });
}

export function useCancelRca(rcaId, projectId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (reason) => api.post(`/rcas/${rcaId}/cancel`, { reason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['rca', rcaId] });
      qc.invalidateQueries({ queryKey: ['rcas', projectId] });
    },
  });
}

export function useNotifications(page = 1) {
  return useQuery({ queryKey: ['notifications', page], queryFn: () => api.get(`/notifications?page=${page}`), refetchInterval: 15_000 });
}

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
}

export function useDashboard(projectId) {
  return useQuery({ queryKey: ['dashboard', projectId], queryFn: () => api.get(`/projects/${projectId}/dashboard`), enabled: Boolean(projectId) });
}

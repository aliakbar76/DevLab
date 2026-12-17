'use client';

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  type CreateProjectInput,
  type CreateTaskInput,
  type Project,
  type ProjectSummary,
  type Task,
  type UpdateProjectInput,
  type UpdateTaskInput,
  type User,
  type WorkspaceDashboard,
} from '@devlab/contracts';
import { apiRequest, useAuthStore } from '@devlab/auth';
import { queryKeys } from '@/lib/query-keys';

async function invalidateWorkspace(queryClient: QueryClient) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all }),
  ]);
}

function useAuthReady() {
  const status = useAuthStore((state) => state.status);
  const userId = useAuthStore((state) => state.user?.id);
  return { ready: status === 'authenticated' && Boolean(userId), userId: userId ?? '' };
}

export function useProjects() {
  const { ready, userId } = useAuthReady();
  return useQuery({
    queryKey: queryKeys.projects.list(userId),
    enabled: ready,
    queryFn: () => apiRequest<ProjectSummary[]>('/projects'),
  });
}

export function useDashboard() {
  const { ready, userId } = useAuthReady();
  return useQuery({
    queryKey: queryKeys.dashboard.byUser(userId),
    enabled: ready,
    queryFn: () => apiRequest<WorkspaceDashboard>('/dashboard'),
  });
}

export function useProject(projectId: string) {
  const { ready, userId } = useAuthReady();
  return useQuery({
    queryKey: queryKeys.projects.detail(userId, projectId),
    enabled: ready && Boolean(projectId),
    queryFn: () => apiRequest<Project>(`/projects/${projectId}`),
  });
}

export function useProjectMembers(projectId: string) {
  const { ready, userId } = useAuthReady();
  return useQuery({
    queryKey: queryKeys.projects.members(userId, projectId),
    enabled: ready && Boolean(projectId),
    queryFn: () => apiRequest<User[]>(`/projects/${projectId}/members`),
  });
}

export function useProjectTasks(projectId: string) {
  const { ready, userId } = useAuthReady();
  return useQuery({
    queryKey: queryKeys.tasks.byProject(userId, projectId),
    enabled: ready && Boolean(projectId),
    queryFn: () => apiRequest<Task[]>(`/projects/${projectId}/tasks`),
  });
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProjectInput) =>
      apiRequest<Project>('/projects', {
        method: 'POST',
        body: input,
      }),
    onSuccess: async () => {
      await invalidateWorkspace(queryClient);
    },
  });
}

export function useUpdateProject(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProjectInput) =>
      apiRequest<Project>(`/projects/${projectId}`, {
        method: 'PATCH',
        body: input,
      }),
    onSuccess: async () => {
      await invalidateWorkspace(queryClient);
    },
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (projectId: string) =>
      apiRequest<{ id: string; deleted: true }>(`/projects/${projectId}`, {
        method: 'DELETE',
      }),
    onSuccess: async () => {
      await invalidateWorkspace(queryClient);
    },
  });
}

export function useCreateTask(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTaskInput) =>
      apiRequest<Task>(`/projects/${projectId}/tasks`, {
        method: 'POST',
        body: input,
      }),
    onSuccess: async () => {
      await invalidateWorkspace(queryClient);
    },
  });
}

export function useUpdateTask(_projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, input }: { taskId: string; input: UpdateTaskInput }) =>
      apiRequest<Task>(`/tasks/${taskId}`, {
        method: 'PATCH',
        body: input,
      }),
    onSuccess: async () => {
      await invalidateWorkspace(queryClient);
    },
  });
}

export function useDeleteTask(_projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (taskId: string) =>
      apiRequest<{ id: string; deleted: true }>(`/tasks/${taskId}`, {
        method: 'DELETE',
      }),
    onSuccess: async () => {
      await invalidateWorkspace(queryClient);
    },
  });
}

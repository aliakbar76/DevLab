'use client';

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  DEFAULT_DEMO_USER_ID,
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
import { apiRequest } from '@/lib/api-client';
import { useDemoUser } from '@/lib/demo-user';
import { queryKeys } from '@/lib/query-keys';

function useRequiredDemoUserId() {
  const { demoUserId, ready } = useDemoUser();
  return { demoUserId, ready: ready && Boolean(demoUserId) };
}

async function invalidateWorkspace(queryClient: QueryClient) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all }),
  ]);
}

export function useUsers() {
  const { demoUserId, ready, setUsers } = useDemoUser();

  const query = useQuery({
    queryKey: queryKeys.users.list(demoUserId ?? 'pending'),
    enabled: ready && Boolean(demoUserId),
    queryFn: async () => {
      if (!demoUserId) throw new Error('Missing demo user');
      const users = await apiRequest<User[]>('/users', { demoUserId });
      setUsers(users);
      return users;
    },
  });

  const bootstrap = useQuery({
    queryKey: queryKeys.users.bootstrap,
    enabled: ready && !demoUserId,
    queryFn: async () => {
      const users = await apiRequest<User[]>('/users', { demoUserId: DEFAULT_DEMO_USER_ID });
      setUsers(users);
      return users;
    },
  });

  return demoUserId ? query : bootstrap;
}

export function useProjects() {
  const { demoUserId, ready } = useRequiredDemoUserId();
  return useQuery({
    queryKey: queryKeys.projects.list(demoUserId ?? ''),
    enabled: ready,
    queryFn: () => {
      if (!demoUserId) throw new Error('Missing demo user');
      return apiRequest<ProjectSummary[]>('/projects', { demoUserId });
    },
  });
}

export function useDashboard() {
  const { demoUserId, ready } = useRequiredDemoUserId();
  return useQuery({
    queryKey: queryKeys.dashboard.byUser(demoUserId ?? ''),
    enabled: ready,
    queryFn: () => {
      if (!demoUserId) throw new Error('Missing demo user');
      return apiRequest<WorkspaceDashboard>('/dashboard', { demoUserId });
    },
  });
}

export function useProject(projectId: string) {
  const { demoUserId, ready } = useRequiredDemoUserId();
  return useQuery({
    queryKey: queryKeys.projects.detail(demoUserId ?? '', projectId),
    enabled: ready && Boolean(projectId),
    queryFn: () => {
      if (!demoUserId) throw new Error('Missing demo user');
      return apiRequest<Project>(`/projects/${projectId}`, { demoUserId });
    },
  });
}

export function useProjectMembers(projectId: string) {
  const { demoUserId, ready } = useRequiredDemoUserId();
  return useQuery({
    queryKey: queryKeys.projects.members(demoUserId ?? '', projectId),
    enabled: ready && Boolean(projectId),
    queryFn: () => {
      if (!demoUserId) throw new Error('Missing demo user');
      return apiRequest<User[]>(`/projects/${projectId}/members`, { demoUserId });
    },
  });
}

export function useProjectTasks(projectId: string) {
  const { demoUserId, ready } = useRequiredDemoUserId();
  return useQuery({
    queryKey: queryKeys.tasks.byProject(demoUserId ?? '', projectId),
    enabled: ready && Boolean(projectId),
    queryFn: () => {
      if (!demoUserId) throw new Error('Missing demo user');
      return apiRequest<Task[]>(`/projects/${projectId}/tasks`, { demoUserId });
    },
  });
}

export function useCreateProject() {
  const { demoUserId } = useDemoUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProjectInput) => {
      if (!demoUserId) throw new Error('Missing demo user');
      return apiRequest<Project>('/projects', {
        method: 'POST',
        body: input,
        demoUserId,
      });
    },
    onSuccess: async () => {
      await invalidateWorkspace(queryClient);
    },
  });
}

export function useUpdateProject(projectId: string) {
  const { demoUserId } = useDemoUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProjectInput) => {
      if (!demoUserId) throw new Error('Missing demo user');
      return apiRequest<Project>(`/projects/${projectId}`, {
        method: 'PATCH',
        body: input,
        demoUserId,
      });
    },
    onSuccess: async () => {
      await invalidateWorkspace(queryClient);
    },
  });
}

export function useDeleteProject() {
  const { demoUserId } = useDemoUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (projectId: string) => {
      if (!demoUserId) throw new Error('Missing demo user');
      return apiRequest<{ id: string; deleted: true }>(`/projects/${projectId}`, {
        method: 'DELETE',
        demoUserId,
      });
    },
    onSuccess: async () => {
      await invalidateWorkspace(queryClient);
    },
  });
}

export function useCreateTask(projectId: string) {
  const { demoUserId } = useDemoUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTaskInput) => {
      if (!demoUserId) throw new Error('Missing demo user');
      return apiRequest<Task>(`/projects/${projectId}/tasks`, {
        method: 'POST',
        body: input,
        demoUserId,
      });
    },
    onSuccess: async () => {
      await invalidateWorkspace(queryClient);
    },
  });
}

export function useUpdateTask(_projectId: string) {
  const { demoUserId } = useDemoUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, input }: { taskId: string; input: UpdateTaskInput }) => {
      if (!demoUserId) throw new Error('Missing demo user');
      return apiRequest<Task>(`/tasks/${taskId}`, {
        method: 'PATCH',
        body: input,
        demoUserId,
      });
    },
    onSuccess: async () => {
      await invalidateWorkspace(queryClient);
    },
  });
}

export function useDeleteTask(_projectId: string) {
  const { demoUserId } = useDemoUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (taskId: string) => {
      if (!demoUserId) throw new Error('Missing demo user');
      return apiRequest<{ id: string; deleted: true }>(`/tasks/${taskId}`, {
        method: 'DELETE',
        demoUserId,
      });
    },
    onSuccess: async () => {
      await invalidateWorkspace(queryClient);
    },
  });
}

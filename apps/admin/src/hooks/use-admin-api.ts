'use client';

import { useQuery } from '@tanstack/react-query';
import type { AdminStats, Project, Task, User } from '@devlab/contracts';
import { apiRequest, useAuthStore } from '@devlab/auth';
import { adminQueryKeys } from '@/lib/query-keys';

function useAuthReady() {
  return useAuthStore((state) => state.status === 'authenticated');
}

export function useAdminStats() {
  const ready = useAuthReady();
  return useQuery({
    queryKey: adminQueryKeys.stats,
    enabled: ready,
    queryFn: ({ signal }) => apiRequest<AdminStats>('/admin/stats', { signal }),
    meta: { errorOwner: 'page' },
  });
}

export function useAdminUsers() {
  const ready = useAuthReady();
  return useQuery({
    queryKey: adminQueryKeys.users,
    enabled: ready,
    queryFn: ({ signal }) => apiRequest<User[]>('/users', { signal }),
    meta: { errorOwner: 'page' },
  });
}

export function useAdminProjects() {
  const ready = useAuthReady();
  return useQuery({
    queryKey: adminQueryKeys.projects,
    enabled: ready,
    queryFn: ({ signal }) => apiRequest<Project[]>('/admin/projects', { signal }),
    meta: { errorOwner: 'page' },
  });
}

export function useAdminTasks() {
  const ready = useAuthReady();
  return useQuery({
    queryKey: adminQueryKeys.tasks,
    enabled: ready,
    queryFn: ({ signal }) => apiRequest<Task[]>('/admin/tasks', { signal }),
    meta: { errorOwner: 'page' },
  });
}

'use client';

import { useQuery } from '@tanstack/react-query';
import type { AdminStats, Project, Task, User } from '@devlab/contracts';
import { apiRequest } from '@/lib/api-client';
import { adminQueryKeys } from '@/lib/query-keys';

export function useAdminStats() {
  return useQuery({
    queryKey: adminQueryKeys.stats,
    queryFn: () => apiRequest<AdminStats>('/admin/stats'),
  });
}

export function useAdminUsers() {
  return useQuery({
    queryKey: adminQueryKeys.users,
    queryFn: () => apiRequest<User[]>('/users'),
  });
}

export function useAdminProjects() {
  return useQuery({
    queryKey: adminQueryKeys.projects,
    queryFn: () => apiRequest<Project[]>('/admin/projects'),
  });
}

export function useAdminTasks() {
  return useQuery({
    queryKey: adminQueryKeys.tasks,
    queryFn: () => apiRequest<Task[]>('/admin/tasks'),
  });
}

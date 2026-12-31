export const queryKeys = {
  users: {
    all: ['users'] as const,
    list: (demoUserId: string) => ['users', demoUserId] as const,
    bootstrap: ['users', 'bootstrap'] as const,
  },
  projects: {
    all: ['projects'] as const,
    list: (demoUserId: string) => ['projects', demoUserId] as const,
    detail: (demoUserId: string, projectId: string) => ['projects', demoUserId, projectId] as const,
    members: (demoUserId: string, projectId: string) =>
      ['projects', demoUserId, projectId, 'members'] as const,
  },
  tasks: {
    all: ['tasks'] as const,
    byProject: (demoUserId: string, projectId: string) => ['tasks', demoUserId, projectId] as const,
  },
  dashboard: {
    all: ['dashboard'] as const,
    byUser: (demoUserId: string) => ['dashboard', demoUserId] as const,
  },
  profile: {
    all: ['profile'] as const,
    current: (userId: string) => ['profile', userId] as const,
  },
};
